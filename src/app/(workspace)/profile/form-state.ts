// Shared between the profile action and its form. Kept out of actions.ts
// because a "use server" file may only export async functions.

export type ProfileState = {
  error?: string;
  fieldErrors?: { name?: string; bio?: string };
  saved?: boolean;
};

export const MAX_NAME_CHARS = 40;
export const MAX_BIO_CHARS = 200;
