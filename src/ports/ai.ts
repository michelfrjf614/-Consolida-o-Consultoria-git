/** Contrato do provedor de IA usado pela página (OCR, extração e enriquecimento de ativos). */
export interface AiImage {
  mediaType: "image/jpeg" | "image/png" | "image/gif" | "image/webp";
  dataBase64: string;
}

export interface AiJsonRequest {
  prompt: string;
  images: AiImage[];
  tier: string;
}

export interface AiJsonResult {
  value: unknown;
  model: string;
  inputTokens?: number;
  outputTokens?: number;
}

export interface AiProvider {
  readonly name: string;
  readonly enabled: boolean;
  readonly model: string;
  readonly maxImages: number;
  /** Retorna o JSON produzido pelo modelo. Lança DomainError em caso de falha. */
  json(req: AiJsonRequest): Promise<AiJsonResult>;
}
