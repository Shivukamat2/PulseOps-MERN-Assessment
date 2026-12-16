import { z } from "zod";

const httpUrlSchema = z
  .string()
  .trim()
  .max(2048)
  .url()
  .refine(
    (value) => {
      try {
        const parsedUrl = new URL(value);
        return (
          ["http:", "https:"].includes(parsedUrl.protocol) &&
          !parsedUrl.username &&
          !parsedUrl.password
        );
      } catch {
        return false;
      }
    },
    "URL must use HTTP or HTTPS and must not contain embedded credentials.",
  );

const monitorFields = {
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(500),
  url: httpUrlSchema,
  intervalSec: z.number().int().min(30).max(3600),
  timeoutMs: z.number().int().min(1000).max(30000),
  method: z.enum(["GET", "HEAD"]),
  expectedStatus: z.number().int().min(100).max(599),
  isActive: z.boolean(),
};

export const createMonitorSchema = z
  .object({
    name: monitorFields.name,
    description: monitorFields.description.optional(),
    url: monitorFields.url,
    intervalSec: monitorFields.intervalSec.optional(),
    timeoutMs: monitorFields.timeoutMs.optional(),
    method: monitorFields.method.optional(),
    expectedStatus: monitorFields.expectedStatus.optional(),
    isActive: monitorFields.isActive.optional(),
  })
  .strict();

export const updateMonitorSchema = createMonitorSchema
  .partial()
  .refine((monitor) => Object.keys(monitor).length > 0, {
    message: "At least one monitor setting must be provided.",
  });

export const listMonitorsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

export const monitorIdParamsSchema = z
  .object({
    id: z.string().regex(/^[0-9a-f]{24}$/i, "Invalid monitor ID."),
  })
  .strict();
