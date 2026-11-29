using System.Text.Json;
using System.Text.Json.Nodes;
using Anthropic;
using Anthropic.Exceptions;
using Anthropic.Models.Beta;
using Anthropic.Models.Beta.Messages;
using Consolidacao.Application;
using Consolidacao.Domain;

namespace Consolidacao.Integrations.Ai;

public sealed record AiOptions(string ApiKey, string Model, string Effort, int MaxTokens, TimeSpan Timeout, int MaxImages, string? BaseUrl = null);

/// <summary>Provedor de IA via API da Anthropic (SDK oficial em C#). A chave fica só no servidor.</summary>
public sealed class AnthropicProvider : IAiProvider
{
    private const string System =
        "Você atende uma ferramenta interna de consolidação de carteiras de investimento. " +
        "Responda SEMPRE e SOMENTE com um único valor JSON válido, no formato pedido pelo usuário, " +
        "sem texto antes ou depois e sem blocos de código Markdown.";

    private readonly AiOptions _o;
    private readonly IAnthropicClient _client;

    public AnthropicProvider(AiOptions o)
    {
        _o = o;
        _client = new AnthropicClient { ApiKey = o.ApiKey, Timeout = o.Timeout, MaxRetries = 2 };
        if (!string.IsNullOrEmpty(o.BaseUrl)) _client = _client.WithOptions(opt => opt with { BaseUrl = o.BaseUrl });
    }

    public string Name => "anthropic";
    public bool Enabled => true;
    public string Model => _o.Model;
    public int MaxImages => _o.MaxImages;

    public async Task<AiJsonResult> JsonAsync(AiJsonRequest req, CancellationToken ct = default)
    {
        var content = new List<BetaContentBlockParam>();
        foreach (var img in req.Images)
            content.Add(new BetaImageBlockParam { Source = new BetaBase64ImageSource { Data = img.DataBase64, MediaType = img.MediaType } });
        content.Add(new BetaTextBlockParam { Text = req.Prompt });

        BetaMessage msg;
        try
        {
            msg = await _client.Beta.Messages.Create(new MessageCreateParams
            {
                Model = _o.Model,
                MaxTokens = _o.MaxTokens,
                System = System,
                OutputConfig = new BetaOutputConfig { Effort = _o.Effort },
                // Se o modelo recusar por política, a API tenta o modelo de reserva recomendado.
                Betas = [AnthropicBeta.ServerSideFallback2026_07_01],
                Fallbacks = new Default(),
                Messages = [new BetaUserMessageParam { Content = content }],
            }, ct);
        }
        catch (AnthropicUnauthorizedException) { throw DomainException.Unavailable("A chave da API de IA foi recusada. Verifique ANTHROPIC_API_KEY."); }
        catch (AnthropicForbiddenException) { throw DomainException.Unavailable("A chave da API de IA não tem permissão. Verifique ANTHROPIC_API_KEY."); }
        catch (AnthropicRateLimitException) { throw DomainException.Upstream("Limite de uso da IA atingido. Tente de novo em instantes."); }
        catch (AnthropicBadRequestException e) { throw DomainException.Upstream($"A IA recusou a requisição: {e.Message}"); }
        catch (AnthropicApiException e) { throw DomainException.Upstream($"Erro da API de IA: {e.Message}"); }
        catch (Exception e) when (e is TaskCanceledException or HttpRequestException && !ct.IsCancellationRequested)
        {
            throw DomainException.Upstream("A IA demorou demais para responder ou está fora do ar.");
        }

        var stop = msg.StopReason?.ToString();
        if (stop == "refusal") throw DomainException.Upstream("A IA recusou este pedido.");
        if (stop == "max_tokens") throw DomainException.Upstream("A resposta da IA ficou longa demais e foi cortada. Tente com menos páginas.");
        var text = string.Concat(msg.Content.Select(b => b.Value).OfType<BetaTextBlock>().Select(t => t.Text));
        return new AiJsonResult(ParseJsonLoose(text), msg.Model.ToString() ?? _o.Model, msg.Usage.InputTokens, msg.Usage.OutputTokens);
    }

    /// <summary>Extrai o JSON da resposta, tolerando cercas ```json e texto em volta.</summary>
    public static JsonNode? ParseJsonLoose(string text)
    {
        var t = text.Trim();
        if (t.StartsWith("```")) t = t[(t.IndexOf('\n') is var i && i >= 0 ? i + 1 : 3)..];
        if (t.EndsWith("```")) t = t[..^3];
        t = t.Trim();
        try { return JsonNode.Parse(t); } catch (JsonException) { /* tenta recortar */ }
        var starts = new[] { t.IndexOf('{'), t.IndexOf('[') }.Where(x => x >= 0).ToArray();
        if (starts.Length == 0) throw DomainException.Upstream("A IA não devolveu JSON.");
        var s = starts.Min();
        var e = Math.Max(t.LastIndexOf('}'), t.LastIndexOf(']'));
        if (e <= s) throw DomainException.Upstream("A IA não devolveu JSON.");
        try { return JsonNode.Parse(t[s..(e + 1)]); }
        catch (JsonException) { throw DomainException.Upstream("A IA devolveu um JSON inválido."); }
    }
}

/// <summary>Usado quando não há chave configurada: a página trata como "IA indisponível".</summary>
public sealed class DisabledAiProvider : IAiProvider
{
    public string Name => "nenhum";
    public bool Enabled => false;
    public string Model => "-";
    public int MaxImages => 0;
    public Task<AiJsonResult> JsonAsync(AiJsonRequest request, CancellationToken ct = default) =>
        throw DomainException.Unavailable("A IA não está configurada neste servidor.");
}
