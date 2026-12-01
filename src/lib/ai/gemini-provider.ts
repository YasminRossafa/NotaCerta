import "server-only";

import { ApiError, GoogleGenAI, type GenerateContentResponse, type Part } from "@google/genai";
import {
  ErroProvider,
  logDebugAi,
  type AiProvider,
  type EntradaProvider,
  type EntradaReescritaUnica,
  type EntradaTranscricao,
} from "@/lib/ai/provider";
import { correcaoModeloResponseSchema, reescritaUnicaResponseSchema } from "@/lib/ai/gemini-schema";

/**
 * Teto generoso de tokens de saída (defesa em profundidade contra truncamento — spec Step 1.4).
 * NOTA: `thinkingConfig`/`thinkingBudget` foi testado manualmente contra a API real e o modelo
 * configurado (`gemini-3.5-flash-lite`) rejeita esse campo com 400 INVALID_ARGUMENT — por isso
 * não é usado aqui. Não é a causa do bug original; ver diagnóstico no PR.
 */
const MAX_OUTPUT_TOKENS_CORRECAO = 8192;
const MAX_OUTPUT_TOKENS_TRANSCRICAO = 4096;
const MAX_OUTPUT_TOKENS_REESCRITA_UNICA = 1024;

const INSTRUCAO_TRANSCRICAO = `Transcreva fielmente o texto manuscrito da imagem anexada (uma redação escolar).
- NÃO corrija ortografia, gramática ou pontuação: copie exatamente como está escrito, erros inclusive.
- Preserve os parágrafos: separe-os por uma linha em branco, na mesma divisão do texto manuscrito.
- Se uma palavra ou trecho estiver ilegível, marque no lugar dela: [ilegível].
- Se a imagem não tiver nenhum texto legível (foto em branco, borrada, não é uma folha escrita), responda apenas com a palavra: ILEGIVEL
- Responda SOMENTE com o texto transcrito (ou ILEGIVEL), sem comentários, sem markdown, sem aspas.`;

export class GeminiProvider implements AiProvider {
  private cliente: GoogleGenAI | null = null;

  private obterCliente(): GoogleGenAI {
    if (!process.env.GEMINI_API_KEY) {
      throw new ErroProvider("configuracao", "GEMINI_API_KEY não configurada no servidor.");
    }
    this.cliente ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    return this.cliente;
  }

  async corrigirRedacao({
    systemPrompt,
    userContent,
    imageBase64,
    imageMime,
  }: EntradaProvider): Promise<string> {
    const modelo = process.env.GEMINI_MODEL;
    if (!modelo) {
      throw new ErroProvider("configuracao", "GEMINI_MODEL não configurado no servidor.");
    }
    const client = this.obterCliente();

    const partes: Part[] = [];
    if (imageBase64 && imageMime) {
      partes.push({ inlineData: { mimeType: imageMime, data: imageBase64 } });
    }
    partes.push({ text: userContent });

    try {
      const resposta = await client.models.generateContent({
        model: modelo,
        contents: [{ role: "user", parts: partes }],
        config: {
          systemInstruction: systemPrompt,
          temperature: 0.2,
          responseMimeType: "application/json",
          responseSchema: correcaoModeloResponseSchema,
          maxOutputTokens: MAX_OUTPUT_TOKENS_CORRECAO,
        },
      });

      return extrairTexto(resposta, {
        etapa: "corrigir",
        comImagem: Boolean(imageBase64),
        bodyLength: userContent.length,
        mimeType: imageMime,
      });
    } catch (e) {
      throw traduzirErro(e);
    }
  }

  async reescreverParagrafo({ systemPrompt, userContent }: EntradaReescritaUnica): Promise<string> {
    const modelo = process.env.GEMINI_MODEL;
    if (!modelo) {
      throw new ErroProvider("configuracao", "GEMINI_MODEL não configurado no servidor.");
    }
    const client = this.obterCliente();

    try {
      const resposta = await client.models.generateContent({
        model: modelo,
        contents: [{ role: "user", parts: [{ text: userContent }] }],
        config: {
          systemInstruction: systemPrompt,
          temperature: 0.2,
          responseMimeType: "application/json",
          responseSchema: reescritaUnicaResponseSchema,
          maxOutputTokens: MAX_OUTPUT_TOKENS_REESCRITA_UNICA,
        },
      });

      return extrairTexto(resposta, {
        etapa: "reescreverParagrafo",
        comImagem: false,
        bodyLength: userContent.length,
      });
    } catch (e) {
      throw traduzirErro(e);
    }
  }

  async transcreverImagem({ imageBase64, imageMime }: EntradaTranscricao): Promise<string> {
    const modelo = process.env.GEMINI_MODEL;
    if (!modelo) {
      throw new ErroProvider("configuracao", "GEMINI_MODEL não configurado no servidor.");
    }
    const client = this.obterCliente();

    try {
      const resposta = await client.models.generateContent({
        model: modelo,
        contents: [
          {
            role: "user",
            parts: [
              { inlineData: { mimeType: imageMime, data: imageBase64 } },
              { text: INSTRUCAO_TRANSCRICAO },
            ],
          },
        ],
        config: {
          temperature: 0.1,
          maxOutputTokens: MAX_OUTPUT_TOKENS_TRANSCRICAO,
        },
      });

      const texto = extrairTexto(resposta, {
        etapa: "transcrever",
        comImagem: true,
        bodyLength: imageBase64.length,
        mimeType: imageMime,
      });
      if (texto.trim().toUpperCase() === "ILEGIVEL") {
        throw new ErroProvider("recusado", "Não conseguimos ler o conteúdo da foto.");
      }
      return texto;
    } catch (e) {
      throw traduzirErro(e);
    }
  }
}

/**
 * Extrai o texto da resposta; se vier vazio, inspeciona finishReason/promptFeedback para
 * distinguir bloqueio de segurança / corte por limite de tokens de uma indisponibilidade real
 * do provedor (spec Step 1: "log finish reason, body length, mimeType").
 */
function extrairTexto(
  resposta: GenerateContentResponse,
  contexto: { etapa: string; comImagem: boolean; bodyLength: number; mimeType?: string },
): string {
  const texto = resposta.text;
  const candidato = resposta.candidates?.[0];
  const finishReason = candidato?.finishReason;
  const blockReason = resposta.promptFeedback?.blockReason;

  logDebugAi(`gemini.${contexto.etapa}`, {
    comImagem: contexto.comImagem,
    bodyLength: contexto.bodyLength,
    mimeType: contexto.mimeType,
    finishReason,
    blockReason,
    textoLength: texto?.length ?? 0,
    usageMetadata: resposta.usageMetadata,
  });

  if (texto) return texto;

  if (blockReason || finishReason === "SAFETY") {
    throw new ErroProvider(
      "recusado",
      "O conteúdo da imagem foi bloqueado pelo filtro de segurança do provedor.",
    );
  }
  if (finishReason === "MAX_TOKENS") {
    throw new ErroProvider("recusado", "A resposta do modelo foi cortada (limite de tokens).");
  }
  throw new ErroProvider("indisponivel", "O modelo não retornou conteúdo.");
}

function traduzirErro(e: unknown): ErroProvider {
  if (e instanceof ErroProvider) return e;
  if (e instanceof ApiError) {
    if (e.status === 401 || e.status === 403) {
      return new ErroProvider("configuracao", "Chave da API Gemini inválida ou sem permissão.");
    }
    if (e.status === 429) {
      return new ErroProvider(
        "limite_taxa",
        "Limite de uso do provedor atingido, tente em instantes.",
      );
    }
    if (e.status === 408 || e.status === 504) {
      return new ErroProvider("timeout", "A conexão com o provedor demorou demais.");
    }
    return new ErroProvider("indisponivel", "O serviço de correção está indisponível.");
  }
  if (e instanceof Error && /timeout|timed out|ETIMEDOUT|ECONNRESET|abort/i.test(e.message)) {
    return new ErroProvider("timeout", "A conexão com o provedor demorou demais.");
  }
  return new ErroProvider("indisponivel", "Falha inesperada ao corrigir.");
}
