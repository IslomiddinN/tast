// database/profileService.ts
import db from './db';

export type KycStatus = 'not_submitted' | 'pending' | 'verified' | 'rejected';

export interface Profile {
  id?: number;
  name: string;
  phone: string;
  avatar: string;
  referrals: number;
  total_earned: number;
  kyc_status?: KycStatus;
  kyc_doc?: string | null;
  synced?: number;
}

export const GUEST_PROFILE: Profile = {
  name: 'Гость',
  phone: '',
  avatar: 'https://i.pravatar.cc/300?u=guest',
  referrals: 0,
  total_earned: 0,
  kyc_status: 'not_submitted',
  kyc_doc: null,
};

export async function getProfile(): Promise<Profile | null> {
  return await db.getFirstAsync<Profile>(
    `SELECT * FROM profile LIMIT 1`
  );
}

export async function resetGuestProfile(): Promise<void> {
  await saveProfile(GUEST_PROFILE);
}

export async function saveProfile(profile: Profile): Promise<void> {
  const existing = await getProfile();
  const kycStatus = profile.kyc_status ?? 'not_submitted';
  const kycDoc = profile.kyc_doc ?? null;

  if (existing) {
    await db.runAsync(
      `UPDATE profile
         SET name = ?, phone = ?, avatar = ?, referrals = ?, total_earned = ?,
             kyc_status = ?, kyc_doc = ?, synced = 0
       WHERE id = ?`,
      [
        profile.name,
        profile.phone,
        profile.avatar,
        profile.referrals,
        profile.total_earned,
        kycStatus,
        kycDoc,
        existing.id!,
      ]
    );
  } else {
    await db.runAsync(
      `INSERT INTO profile (name, phone, avatar, referrals, total_earned, kyc_status, kyc_doc, synced)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0)`,
      [
        profile.name,
        profile.phone,
        profile.avatar,
        profile.referrals,
        profile.total_earned,
        kycStatus,
        kycDoc,
      ]
    );
  }
}

export async function seedProfile(): Promise<void> {
  const existing = await getProfile();
  if (existing) return;

  await db.runAsync(
    `INSERT INTO profile (name, phone, avatar, referrals, total_earned, kyc_status)
     VALUES (?, ?, ?, ?, ?, ?)`,
    ['Магомед', '+992 927 77 88 99', 'https://i.pravatar.cc/300?u=magomed', 52, 312400, 'not_submitted']
  );
}
