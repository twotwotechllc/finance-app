import "server-only";
import { db } from "@/db";
import { categories, categoryGroups } from "@/db/schema";
import { templateGroups, type TemplateKey } from "@/lib/templates";

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Create the groups and envelopes of a starter template. */
export async function applyTemplate(tx: Tx, userId: string, key: TemplateKey, lang: "en" | "sq") {
  const ids: Record<string, string> = {};
  for (const [gi, group] of templateGroups(key, lang).entries()) {
    const [g] = await tx.insert(categoryGroups).values({ userId, name: group.name, sortOrder: gi }).returning({ id: categoryGroups.id });
    if (!group.categories.length) continue;
    const rows = await tx
      .insert(categories)
      .values(group.categories.map((name, ci) => ({ userId, groupId: g.id, name, sortOrder: ci })))
      .returning({ id: categories.id, name: categories.name });
    for (const r of rows) ids[r.name] = r.id;
  }
  return ids;
}
