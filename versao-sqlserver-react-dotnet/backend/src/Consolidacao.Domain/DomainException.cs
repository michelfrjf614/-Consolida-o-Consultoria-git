namespace Consolidacao.Domain;

/// <summary>Tipos de erro de negócio, independentes de HTTP e de banco. A API traduz para status.</summary>
public enum ErrorCode
{
    Invalid,
    NotFound,
    Conflict,
    Forbidden,
    Unavailable,
    TooLarge,
    Upstream,
}

public sealed class DomainException(ErrorCode code, string message, object? details = null) : Exception(message)
{
    public ErrorCode Code { get; } = code;
    public object? Details { get; } = details;

    public static DomainException Invalid(string m, object? d = null) => new(ErrorCode.Invalid, m, d);
    public static DomainException NotFound(string m) => new(ErrorCode.NotFound, m);
    public static DomainException Forbidden(string m) => new(ErrorCode.Forbidden, m);
    public static DomainException Unavailable(string m, object? d = null) => new(ErrorCode.Unavailable, m, d);
    public static DomainException TooLarge(string m) => new(ErrorCode.TooLarge, m);
    public static DomainException Upstream(string m, object? d = null) => new(ErrorCode.Upstream, m, d);

    /// <summary>Código usado no JSON de erro (o mesmo da versão light, que a página e o bridge já entendem).</summary>
    public string WireCode => Code switch
    {
        ErrorCode.Invalid => "invalid",
        ErrorCode.NotFound => "not_found",
        ErrorCode.Conflict => "conflict",
        ErrorCode.Forbidden => "forbidden",
        ErrorCode.Unavailable => "unavailable",
        ErrorCode.TooLarge => "too_large",
        _ => "upstream",
    };
}
