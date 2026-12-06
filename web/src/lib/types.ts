export interface Profile { uid: string; name: string; email?: string; photo?: string; number: string }
export interface ChatEntry { id: string; last?: string; lastAt?: number; lastKind?: string; unread?: number; hidden?: boolean }
export interface ChatMeta {
  type: 'direct' | 'group' | 'self';
  members: Record<string, true>;
  admins?: Record<string, true>;
  title?: string;
  blockedBy?: Record<string, true>;
}
export type MsgKind = 'text' | 'gif' | 'image' | 'video' | 'audio' | 'file';
export interface Msg { id: string; from: string; kind: MsgKind; text?: string; url?: string; at: number }
export type Payload = { kind: 'text'; text: string } | { kind: Exclude<MsgKind, 'text'>; url: string };
export interface StatusItem { kind: 'image' | 'video'; url: string; caption?: string }
export interface Status {
  id: string; uid: string; kind: 'text' | 'media'; text?: string; bg?: string;
  items?: StatusItem[]; createdAt: number; expiresAt: number;
}
