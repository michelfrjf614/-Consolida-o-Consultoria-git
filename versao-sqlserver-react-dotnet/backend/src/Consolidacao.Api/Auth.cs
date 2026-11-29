using System.Collections.Concurrent;
using System.Security.Cryptography;
using System.Text;
using Consolidacao.Application;
using Consolidacao.Domain;

namespace Consolidacao.Api;

/// <summary>
/// Usuários vindos de ADMIN_USER/ADMIN_PASSWORD e AUTH_USERS ("nome:senha:perfil,...").
/// Para Microsoft Entra ID ou uma API de validação de usuários, escreve-se outro IAuthProvider.
/// </summary>
public sealed class EnvUsersProvider : IAuthProvider
{
    private sealed record Stored(string Username, string Role, byte[] Salt, byte[] Hash);

    private const int Iterations = 100_000;
    private readonly Dictionary<string, Stored> _users = new(StringComparer.OrdinalIgnoreCase);
    private readonly Stored _dummy = new("", "", RandomNumberGenerator.GetBytes(16), RandomNumberGenerator.GetBytes(32));

    public string Name => "env";

    public EnvUsersProvider(string adminUser, string adminPassword, string? extra)
    {
        Add(adminUser, adminPassword, Roles.Admin);
        foreach (var item in (extra ?? "").Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
        {
            var p = item.Split(':');
            if (p.Length < 2 || p[0] == "" || p[1] == "") throw new InvalidOperationException("AUTH_USERS inválido: use nome:senha:perfil separados por vírgula.");
            var role = p.Length > 2 && p[2] != "" ? p[2] : Roles.User;
            if (role is not (Roles.Admin or Roles.User)) throw new InvalidOperationException($"AUTH_USERS: perfil inválido \"{role}\" (use admin ou user).");
            Add(p[0], p[1], role);
        }
    }

    private static byte[] Hash(string pw, byte[] salt) => Rfc2898DeriveBytes.Pbkdf2(Encoding.UTF8.GetBytes(pw), salt, Iterations, HashAlgorithmName.SHA256, 32);

    private void Add(string u, string pw, string role)
    {
        var salt = RandomNumberGenerator.GetBytes(16);
        _users[u] = new Stored(u, role, salt, Hash(pw, salt));
    }

    public Task<SessionUser?> VerifyAsync(string username, string password, CancellationToken ct = default)
    {
        _users.TryGetValue(username ?? "", out var u);
        // Sempre calcula o hash, mesmo para usuário inexistente, para não revelar quem existe pelo tempo de resposta.
        var refUser = u ?? _dummy;
        var ok = CryptographicOperations.FixedTimeEquals(Hash(password ?? "", refUser.Salt), refUser.Hash);
        return Task.FromResult(u is not null && ok ? new SessionUser(u.Username, u.Role) : null);
    }
}

/// <summary>Limita tentativas de login por IP (5 erros em 15 min bloqueiam por 15 min).</summary>
public sealed class LoginThrottle(int max = 5, TimeSpan? window = null, Func<DateTimeOffset>? now = null)
{
    private readonly TimeSpan _window = window ?? TimeSpan.FromMinutes(15);
    private readonly Func<DateTimeOffset> _now = now ?? (() => DateTimeOffset.UtcNow);
    private readonly ConcurrentDictionary<string, (int N, DateTimeOffset First)> _hits = new();

    public bool Blocked(string ip)
    {
        if (!_hits.TryGetValue(ip, out var h)) return false;
        if (_now() - h.First > _window) { _hits.TryRemove(ip, out _); return false; }
        return h.N >= max;
    }

    public void Fail(string ip) =>
        _hits.AddOrUpdate(ip, _ => (1, _now()), (_, h) => _now() - h.First > _window ? (1, _now()) : (h.N + 1, h.First));

    public void Success(string ip) => _hits.TryRemove(ip, out _);
}
