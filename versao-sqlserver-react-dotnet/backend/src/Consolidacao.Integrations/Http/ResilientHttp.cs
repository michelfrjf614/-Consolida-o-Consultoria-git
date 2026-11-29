using System.Diagnostics;
using Consolidacao.Domain;

namespace Consolidacao.Integrations.Http;

public delegate void IntegrationLogger(string integration, string operation, string status, long latencyMs, string? error);

/// <summary>
/// Disjuntor: após <c>threshold</c> falhas seguidas, para de chamar o serviço por <c>cooldown</c>
/// ("open"); depois deixa passar uma chamada de teste ("half-open").
/// </summary>
public sealed class CircuitBreaker(int threshold = 5, TimeSpan? cooldown = null, Func<DateTimeOffset>? now = null)
{
    private readonly TimeSpan _cooldown = cooldown ?? TimeSpan.FromSeconds(30);
    private readonly Func<DateTimeOffset> _now = now ?? (() => DateTimeOffset.UtcNow);
    private int _failures;
    private DateTimeOffset _openedAt;

    public string State => _failures < threshold ? "closed" : _now() - _openedAt >= _cooldown ? "half-open" : "open";
    public bool CanPass => State != "open";
    public void Success() => Interlocked.Exchange(ref _failures, 0);
    public void Failure()
    {
        if (Interlocked.Increment(ref _failures) >= threshold) _openedAt = _now();
    }
}

public sealed class HttpStatusException(int status, string body) : Exception($"HTTP {status}")
{
    public int Status { get; } = status;
    public string Body { get; } = body;
}

/// <summary>HttpClient com timeout, novas tentativas (só erros transitórios), disjuntor e log — base de todas as integrações.</summary>
public sealed class ResilientHttp(HttpClient http, string integration, TimeSpan timeout, int retries = 1, CircuitBreaker? breaker = null, IntegrationLogger? log = null)
{
    public CircuitBreaker Breaker { get; } = breaker ?? new CircuitBreaker();
    public string? LastError { get; private set; }

    private static bool Transient(Exception e) => e is not HttpStatusException h || h.Status == 429 || h.Status >= 500;

    /// <summary>Envia a requisição. <paramref name="build"/> é chamado a cada tentativa (HttpRequestMessage não pode ser reenviada).</summary>
    public async Task<HttpResponseMessage> SendAsync(string operation, Func<HttpRequestMessage> build, CancellationToken ct = default)
    {
        if (!Breaker.CanPass)
            throw DomainException.Unavailable($"{integration} está temporariamente indisponível (muitas falhas seguidas). Tente de novo em instantes.");
        Exception? last = null;
        for (var i = 0; i <= retries; i++)
        {
            var sw = Stopwatch.StartNew();
            using var cts = CancellationTokenSource.CreateLinkedTokenSource(ct);
            cts.CancelAfter(timeout);
            try
            {
                var res = await http.SendAsync(build(), HttpCompletionOption.ResponseHeadersRead, cts.Token);
                if (!res.IsSuccessStatusCode)
                {
                    var body = await res.Content.ReadAsStringAsync(cts.Token);
                    res.Dispose();
                    throw new HttpStatusException((int)res.StatusCode, body.Length > 500 ? body[..500] : body);
                }
                // lê o corpo ainda dentro do prazo
                await res.Content.LoadIntoBufferAsync(cts.Token);
                Breaker.Success();
                LastError = null;
                log?.Invoke(integration, operation, "ok", sw.ElapsedMilliseconds, null);
                return res;
            }
            catch (Exception e) when (e is HttpStatusException or HttpRequestException or OperationCanceledException && !ct.IsCancellationRequested)
            {
                last = e;
                LastError = Describe(e);
                log?.Invoke(integration, operation, "error", sw.ElapsedMilliseconds, LastError);
                if (!Transient(e) || i == retries) break;
                await Task.Delay(300 * (1 << i), ct);
            }
        }
        Breaker.Failure();
        if (last is HttpStatusException { Status: 401 or 403 } h)
            throw DomainException.Upstream($"{integration} recusou a autenticação (HTTP {h.Status}). Verifique a credencial.");
        throw DomainException.Upstream($"Falha ao chamar {integration}: {Describe(last!)}");
    }

    private string Describe(Exception e) => e switch
    {
        HttpStatusException h => $"HTTP {h.Status}",
        OperationCanceledException => $"sem resposta em {(int)timeout.TotalSeconds}s",
        _ => e.Message,
    };
}
