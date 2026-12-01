import 'server-only';

import { asc, eq } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { passkey, user } from '@/db/schema';

export interface PasskeyView {
  id: string;
  name: string;
  createdAt: Date | null;
  /** 'multiDevice' passkeys sync through a password manager or a platform account. */
  synced: boolean;
}

/** What the Account page shows about 2FA and passkeys: never a secret or a key. */
export async function getSecurityState(
  userId: string,
): Promise<{ twoFactorEnabled: boolean; passkeys: PasskeyView[] }> {
  const db = getDb();
  const [[row], keys] = await Promise.all([
    db.select({ enabled: user.twoFactorEnabled }).from(user).where(eq(user.id, userId)).limit(1),
    db
      .select({
        id: passkey.id,
        name: passkey.name,
        createdAt: passkey.createdAt,
        deviceType: passkey.deviceType,
      })
      .from(passkey)
      .where(eq(passkey.userId, userId))
      .orderBy(asc(passkey.createdAt)),
  ]);
  return {
    twoFactorEnabled: row?.enabled === true,
    passkeys: keys.map((key) => ({
      id: key.id,
      name: key.name || 'Passkey',
      createdAt: key.createdAt,
      synced: key.deviceType === 'multiDevice',
    })),
  };
}
