import { z } from 'zod';

export const LoginRequest = z.object({
  email: z.string().max(254).describe('e.g. anna@example.com'),
  password: z.string().max(200).describe('e.g. anna-demo-password'),
});

export const UserResponse = z.strictObject({ id: z.number().int(), name: z.string(), email: z.string() });

export const LoginResponse = z.strictObject({
  accessToken: z.string().describe('JWT; send it as "Authorization: Bearer <token>"'),
  tokenType: z.literal('Bearer'),
  expiresIn: z.number().int().describe('Seconds until the token expires'),
  user: UserResponse,
});
