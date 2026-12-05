namespace ColetaPosicao;

/// <summary>Erros com código de saída próprio (iguais aos da versão Python).</summary>
public class ErroColeta(string mensagem, Exception? causa = null) : Exception(mensagem, causa)
{
    public virtual int CodigoSaida => 1;
    public virtual string Tipo => "erro_inesperado";
}

public sealed class ErroParametros(string m, Exception? c = null) : ErroColeta(m, c)
{
    public override int CodigoSaida => 2;
    public override string Tipo => "parametros_invalidos";
}

public sealed class ErroAutenticacao(string m, Exception? c = null) : ErroColeta(m, c)
{
    public override int CodigoSaida => 3;
    public override string Tipo => "autenticacao";
}

public sealed class ErroExtracao(string m, Exception? c = null) : ErroColeta(m, c)
{
    public override int CodigoSaida => 4;
    public override string Tipo => "extracao";
}

public sealed class ErroNavegacao(string m, Exception? c = null) : ErroColeta(m, c)
{
    public override int CodigoSaida => 5;
    public override string Tipo => "navegacao_indisponivel";
}
