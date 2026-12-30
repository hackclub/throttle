"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { setLike } from "@/lib/explore";

const input = z.object({ projectId: z.string().regex(/^[\w-]{1,64}$/), liked: z.boolean() });

/** Takes the wanted state rather than toggling, so a double click can't flip it back. Never throws. */
export async function likeProject(projectId: string, liked: boolean): Promise<void> {
  const parsed = input.safeParse({ projectId, liked });
  if (!parsed.success) return;
  try {
    const user = await getCurrentUser();
    if (user) await setLike(user.id, parsed.data.projectId, parsed.data.liked);
    // Even when nothing was saved, so the button shows how things really are.
    revalidatePath("/explore");
    revalidatePath(`/projects/${parsed.data.projectId}`);
  } catch (error) {
    console.error("Couldn't save a like", error);
  }
}
