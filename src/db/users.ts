import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import { users } from './schema.ts';

const INITIAL_ADMIN_EMAIL = 'lilotokens@gmail.com';

export async function getOrCreateUser(uid: string, email: string, displayName?: string) {
  try {
    const isInitialAdmin = email.toLowerCase() === INITIAL_ADMIN_EMAIL.toLowerCase();
    const existing = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (existing.length > 0) {
      const current = existing[0];
      if (isInitialAdmin && current.role !== 'admin') {
        const [updated] = await db
          .update(users)
          .set({ role: 'admin', email })
          .where(eq(users.uid, uid))
          .returning();
        return updated;
      }
      return current;
    }

    const [created] = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName: displayName || email.split('@')[0],
        role: isInitialAdmin ? 'admin' : 'user',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email },
      })
      .returning();

    return created;
  } catch (error) {
    console.error('Failed to get or create user:', error);
    throw new Error('Database user lookup failed.', { cause: error });
  }
}
