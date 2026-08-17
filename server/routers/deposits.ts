import { z } from "zod";
import { protectedProcedure, rateLimitedProcedure, router } from "../_core/trpc";
import { createDeposit, listDeposits, uploadDepositProof } from "../features";
import { moneyAmount } from "../_core/money";

const proofInput = z.object({
  data: z.string().min(1).max(28_000_000),
  mimeType: z
    .string()
    .regex(/^image\/(png|jpe?g|webp|gif|heic|heif|bmp)$/, "Proof must be a supported image"),
  fileName: z.string().max(120).optional().nullable(),
});

// Harden the money-sensitive endpoints against runaway clients.
const depositCreateLimit = rateLimitedProcedure({ name: "deposits.create", limit: 10, windowMs: 60_000 });
const proofUploadLimit = rateLimitedProcedure({ name: "deposits.uploadProof", limit: 15, windowMs: 60_000 });

export const depositsRouter = router({
  /**
   * Protected: submit a manual deposit request (pending until admin approval).
   * The transaction ID is required and duplicates it for pending/approved
   * deposits are rejected server-side. The wallet is never credited here.
   */
  create: protectedProcedure
    .use(depositCreateLimit)
    .input(
      z.object({
        amount: moneyAmount(),
        paymentMethodId: z.number().int().positive(),
        transactionId: z.string().trim().min(1).max(100),
        reference: z.string().trim().max(255).optional().nullable(),
        senderName: z.string().trim().max(200).optional().nullable(),
        senderAccountNumber: z.string().trim().max(100).optional().nullable(),
        proofUrl: z.string().trim().max(500).optional().nullable(),
        proofKey: z.string().trim().max(500).optional().nullable(),
      }),
    )
    .mutation(({ ctx, input }) =>
      createDeposit(ctx.user.id, {
        amount: input.amount.toFixed(2),
        paymentMethodId: input.paymentMethodId,
        transactionId: input.transactionId,
        reference: input.reference ?? null,
        senderName: input.senderName ?? null,
        senderAccountNumber: input.senderAccountNumber ?? null,
        proofUrl: input.proofUrl ?? null,
        proofKey: input.proofKey ?? null,
      }),
    ),

  /**
   * Protected: upload a payment-proof screenshot to storage. Returns
   * { key, url }; only the key/url are stored on the deposit row.
   */
  uploadProof: protectedProcedure
    .use(proofUploadLimit)
    .input(proofInput)
    .mutation(async ({ ctx, input }) =>
      uploadDepositProof({ dataBase64: input.data, mimeType: input.mimeType, fileName: input.fileName }),
    ),

  /** Protected: current user's deposit history, newest first. */
  list: protectedProcedure.query(({ ctx }) => listDeposits(ctx.user.id)),
});