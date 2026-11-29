import Anthropic from "@anthropic-ai/sdk";
import type { Config } from "../../config.js";
import { unavailable, upstream } from "../../domain/errors.js";
import type { AiJsonRequest, AiJsonResult, AiProvider } from "../../ports/ai.js";

const SYSTEM =
  "Você atende uma ferramenta interna de consolidação de carteiras de investimento. " +
  "Responda SEMPRE e SOMENTE com um único valor JSON válido, no formato pedido pelo usuário, " +
  "sem texto antes ou depois e sem blocos de código Markdown.";

/** Extrai o JSON da resposta, tolerando cercas ```json e texto em volta. */
export function parseJsonLoose(text: string): unknown {
  const t = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    return JSON.parse(t);
  } catch {
    /* tenta recortar */
  }
  const starts = [t.indexOf("{"), t.indexOf("[")].filter((i) => i >= 0);
  if (!starts.length) throw upstream("A IA não devolveu JSON.");
  const s = Math.min(...starts);
  const e = Math.max(t.lastIndexOf("}"), t.lastIndexOf("]"));
  if (e <= s) throw upstream("A IA não devolveu JSON.");
  try {
    return JSON.parse(t.slice(s, e + 1));
  } catch {
    throw upstream("A IA devolveu um JSON inválido.");
  }
}

/** Provedor de IA via API da Anthropic. A chave fica só no servidor. */
export class AnthropicProvider implements AiProvider {
  readonly name = "anthropic";
  readonly enabled = true;
  readonly model: string;
  readonly maxImages: number;
  private client: Anthropic;

  constructor(
    private cfg: Pick<Config, "ANTHROPIC_API_KEY" | "AI_MODEL" | "AI_EFFORT" | "AI_MAX_TOKENS" | "AI_TIMEOUT_MS" | "AI_MAX_IMAGES">,
    client?: Anthropic,
  ) {
    this.model = cfg.AI_MODEL;
    this.maxImages = cfg.AI_MAX_IMAGES;
    this.client = client ?? new Anthropic({ apiKey: cfg.ANTHROPIC_API_KEY, timeout: cfg.AI_TIMEOUT_MS, maxRetries: 2 });
  }

  async json(req: AiJsonRequest): Promise<AiJsonResult> {
    const content: Anthropic.Beta.BetaContentBlockParam[] = [
      ...req.images.map(
        (i): Anthropic.Beta.BetaImageBlockParam => ({ type: "image", source: { type: "base64", media_type: i.mediaType, data: i.dataBase64 } }),
      ),
      { type: "text", text: req.prompt },
    ];
    let msg: Anthropic.Beta.BetaMessage;
    try {
      // Streaming evita timeout HTTP em respostas longas (ex.: OCR de várias páginas).
      const stream = this.client.beta.messages.stream({
        model: this.model,
        max_tokens: this.cfg.AI_MAX_TOKENS,
        system: SYSTEM,
        output_config: { effort: this.cfg.AI_EFFORT },
        // Se o modelo recusar por política, a API tenta o modelo de reserva recomendado.
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        messages: [{ role: "user", content }],
      });
      msg = await stream.finalMessage();
    } catch (e) {
      if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) {
        throw unavailable("A chave da API de IA foi recusada. Verifique ANTHROPIC_API_KEY.");
      }
      if (e instanceof Anthropic.RateLimitError) throw upstream("Limite de uso da IA atingido. Tente de novo em instantes.");
      if (e instanceof Anthropic.BadRequestError) throw upstream(`A IA recusou a requisição: ${e.message}`);
      if (e instanceof Anthropic.APIConnectionTimeoutError) throw upstream("A IA demorou demais para responder.");
      if (e instanceof Anthropic.APIError) throw upstream(`Erro da API de IA (${e.status ?? "rede"}).`);
      throw e;
    }
    if (msg.stop_reason === "refusal") throw upstream("A IA recusou este pedido.", msg.stop_details ?? undefined);
    if (msg.stop_reason === "max_tokens") throw upstream("A resposta da IA ficou longa demais e foi cortada. Tente com menos páginas.");
    const text = msg.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
    return { value: parseJsonLoose(text), model: msg.model, inputTokens: msg.usage.input_tokens, outputTokens: msg.usage.output_tokens };
  }
}

/** Usado quando não há chave configurada: a página trata como "IA indisponível". */
export class DisabledAiProvider implements AiProvider {
  readonly name = "nenhum";
  readonly enabled = false;
  readonly model = "-";
  readonly maxImages = 0;
  async json(): Promise<AiJsonResult> {
    throw unavailable("A IA não está configurada neste servidor.");
  }
}
