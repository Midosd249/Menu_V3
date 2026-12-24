import { z } from "zod";

export const customerRegistrationSchema = z
  .object({
    fullName: z.string().trim().min(2).max(100),
    // Optional at signup (audit batch 3): the Saudi phone is collected in
    // the onboarding step instead, where its purpose is clear. If given
    // here it must still be a plausible phone string; Saudi-number
    // validation stays server-side in validateCustomerRegistrationContract.
    phone: z.union([z.literal(""), z.string().trim().min(8).max(30)]).optional(),
    email: z.string().trim().email().max(320),
    password: z.string().min(8).max(128),
    confirmPassword: z.string().min(8).max(128),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

export const GENERIC_REGISTRATION_ERROR = {
  ar: "تعذر إنشاء الحساب. راجع البيانات وحاول مرة أخرى.",
  en: "We couldn't create the account. Check your details and try again.",
} as const;
