import { useEffect, useState } from 'react';
import { getProfile, selfChatId } from '../lib/db';
import { contactTitle, selfTitle } from '../lib/format';
import type { ChatMeta, Profile } from '../lib/types';

export interface ChatInfo {
  id: string; type: 'direct' | 'group' | 'self'; title: string; photo?: string;
  otherUid?: string; otherNumber?: string; saved: boolean;
  memberIds: string[]; isAdmin: boolean; blockedBy: string[]; meta: ChatMeta | null;
}

export async function resolveInfo(chatId: string, meta: ChatMeta | null, me: Profile, contacts: Record<string, string>): Promise<ChatInfo> {
  const memberIds = meta ? Object.keys(meta.members) : [];
  const isAdmin = !!meta?.admins?.[me.uid];
  const blocked = meta?.blockedBy ? Object.keys(meta.blockedBy) : [];
  if (chatId === selfChatId(me.uid) || meta?.type === 'self') {
    return { id: chatId, type: 'self', title: selfTitle(me.number), photo: me.photo, saved: false, memberIds: [me.uid], isAdmin: false, blockedBy: [], meta };
  }
  if (meta?.type === 'group' || (!meta && chatId.startsWith('g_'))) {
    if (!meta) return { id: chatId, type: 'group', title: 'Group', saved: false, memberIds: [], isAdmin: false, blockedBy: [], meta };
    return { id: chatId, type: 'group', title: meta?.title || 'Group', saved: false, memberIds, isAdmin, blockedBy: blocked, meta };
  }
  const otherUid = memberIds.find((u) => u !== me.uid) ?? chatId.split('_').find((u) => u !== me.uid);
  const other = otherUid ? await getProfile(otherUid) : null;
  const number = other?.number;
  const saved = !!(number && contacts[number]);
  return { id: chatId, type: 'direct', title: contactTitle(number ? contacts[number] : undefined, number), photo: other?.photo, otherUid, otherNumber: number, saved, memberIds, isAdmin: false, blockedBy: blocked, meta };
}

export function useChatInfo(chatId: string, meta: ChatMeta | null, me: Profile, contacts: Record<string, string>): ChatInfo | null {
  const [info, setInfo] = useState<ChatInfo | null>(null);
  useEffect(() => {
    let live = true;
    resolveInfo(chatId, meta, me, contacts).then((i) => live && setInfo(i));
    return () => { live = false; };
  }, [chatId, meta, me, contacts]);
  return info && info.id === chatId ? info : null;
}
