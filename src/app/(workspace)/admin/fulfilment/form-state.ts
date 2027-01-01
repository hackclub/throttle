// Shared between the fulfilment actions and their forms. Kept out of actions.ts
// because a "use server" file may only export async functions.

export type FulfilState = { error?: string; done?: true };
