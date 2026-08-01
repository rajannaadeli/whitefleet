import { useState, useRef, useEffect } from 'react';
import { Send, Search, MessageCircle } from 'lucide-react';
import { format, isToday } from 'date-fns';
import { PageHeader } from '@/components/shared/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { useApiQuery } from '@/hooks/use-api';
import { useAuth } from '@/hooks/use-auth';
import { useCompany } from '@/hooks/use-company';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { IconButton } from '@/components/shared/icon-button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/lib/supabase';

// ─── Types ─────────────────────────────────────────────────────────────────────

interface Channel {
  id: string;
  name: string;
  type: string;
  lastMessage: string | null;
  lastMessageAt: string | null;
  memberCount: number;
  unreadCount: number;
  members: Array<{ userId: string; role: string; name: string }>;
}

interface Message {
  id: string;
  content: string;
  createdAt: string | null;
  isMine: boolean;
  sender: {
    id: string;
    name: string;
    email: string | null;
    profilePhoto: string | null;
  };
}

// ─── Components ────────────────────────────────────────────────────────────────

function ChannelItem({ ch, active, onClick }: { ch: Channel; active: boolean; onClick: () => void }) {
  const initials = (ch.name || 'C').slice(0, 2).toUpperCase();

  return (
    <button
      onClick={onClick}
      className={`w-full flex items-center gap-3 p-3 rounded-lg text-left transition-colors ${
        active ? 'bg-primary/10' : 'hover:bg-muted/50'
      }`}
    >
      <Avatar className="size-9 shrink-0">
        <AvatarFallback className={`text-xs ${active ? 'bg-primary text-primary-foreground' : 'bg-muted'}`}>
          {initials}
        </AvatarFallback>
      </Avatar>
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium truncate">{ch.name}</p>
          {ch.unreadCount > 0 && (
            <Badge className="text-xs bg-primary text-primary-foreground size-5 flex items-center justify-center p-0 rounded-full">
              {ch.unreadCount}
            </Badge>
          )}
        </div>
        {ch.lastMessage && <p className="text-xs text-muted-foreground truncate mt-0.5">{ch.lastMessage}</p>}
      </div>
    </button>
  );
}

function MessageBubble({ msg }: { msg: Message }) {
  const { name, profilePhoto } = msg.sender;
  const initials = name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase() || '?';
  const time = msg.createdAt
    ? isToday(new Date(msg.createdAt))
      ? format(new Date(msg.createdAt), 'HH:mm')
      : format(new Date(msg.createdAt), 'd MMM HH:mm')
    : '';

  return (
    <div className={`flex gap-2 ${msg.isMine ? 'flex-row-reverse' : ''}`}>
      {!msg.isMine && (
        <Avatar className="size-7 shrink-0 mt-auto">
          <AvatarImage src={profilePhoto ?? undefined} />
          <AvatarFallback className="text-[10px] bg-muted">{initials}</AvatarFallback>
        </Avatar>
      )}
      <div className={`max-w-[75%] ${msg.isMine ? 'items-end' : 'items-start'} flex flex-col`}>
        {!msg.isMine && <p className="text-[10px] text-muted-foreground mb-1 ml-1">{name}</p>}
        <div
          className={`rounded-2xl px-3.5 py-2 text-sm whitespace-pre-wrap break-words ${
            msg.isMine
              ? 'bg-primary text-primary-foreground rounded-br-sm'
              : 'bg-muted/80 rounded-bl-sm'
          }`}
        >
          {msg.content}
        </div>
        <p className="text-[9px] text-muted-foreground mt-1 mx-1">{time}</p>
      </div>
    </div>
  );
}

// ─── Main Page ─────────────────────────────────────────────────────────────────

export function TeamChatPage() {
  const { api } = useAuth();
  const { companyId } = useCompany();

  const [activeChannel, setActiveChannel] = useState<Channel | null>(null);
  const [text, setText] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [sending, setSending] = useState(false);
  const [search, setSearch] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);

  // Load Channels
  const { data: channelsRaw, loading: channelsLoading, refetch: refetchChannels } = useApiQuery<any>(
    api,
    `/api/social/channels?companyId=${companyId}`
  );
  const channels: Channel[] = channelsRaw?.data || [];
  const filtered = channels.filter((c) => !search || c.name.toLowerCase().includes(search.toLowerCase()));

  // Load Messages for active channel
  const { data: msgsRaw, loading: msgLoading, refetch: refetchMessages } = useApiQuery<any>(
    api,
    activeChannel ? `/api/social/channels/${activeChannel.id}/messages?companyId=${companyId}` : (null as any)
  );

  // Update messages state when query completes
  useEffect(() => {
    if (msgsRaw?.data) {
      setMessages(msgsRaw.data);
    }
  }, [msgsRaw]);

  // Scroll to bottom on new messages
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Supabase Realtime Subscription
  useEffect(() => {
    if (!activeChannel) return;

    const channel = supabase
      .channel(`public:messages:chat_id=eq.${activeChannel.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `chat_id=eq.${activeChannel.id}`,
        },
        () => {
          // Instead of piecing together the payload (which lacks user joins), 
          // just refetch the message list to ensure full data consistency.
          refetchMessages?.();
          refetchChannels?.();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [activeChannel?.id, refetchMessages, refetchChannels]);

  // Send Message
  const send = async () => {
    if (!text.trim() || !activeChannel) return;
    const content = text;
    setText('');
    setSending(true);

    // Optimistic UI
    const optimistic: Message = {
      id: `temp-${Date.now()}`,
      content,
      createdAt: new Date().toISOString(),
      isMine: true,
      sender: { id: 'me', name: 'You', email: null, profilePhoto: null },
    };
    setMessages((prev) => [...prev, optimistic]);

    const res = await api.post(`/api/social/channels/${activeChannel.id}/messages?companyId=${companyId}`, { content });
    if (!res.ok) {
      // Revert optimistic insert on failure
      setMessages((prev) => prev.filter((m) => m.id !== optimistic.id));
    } else {
      refetchMessages?.();
      refetchChannels?.();
    }
    setSending(false);
  };

  return (
    <div className="space-y-0">
      <PageHeader title="Team Chat" description="Real-time messaging channels" />

      <div className="flex h-[calc(100vh-13rem)] overflow-hidden rounded-xl border bg-card mt-6 shadow-sm">
        {/* Sidebar */}
        <div className="w-72 shrink-0 border-r flex flex-col bg-muted/10">
          <div className="p-3 border-b bg-card">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-9 h-9 text-sm bg-muted/50 border-transparent focus-visible:border-primary focus-visible:ring-0"
                placeholder="Search channels…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {channelsLoading ? (
              Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-16 rounded-lg" />)
            ) : filtered.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-center p-4">
                <MessageCircle className="size-8 text-muted-foreground/30 mb-2" />
                <p className="text-sm text-muted-foreground">No channels found</p>
              </div>
            ) : (
              filtered.map((ch) => (
                <ChannelItem
                  key={ch.id}
                  ch={ch}
                  active={activeChannel?.id === ch.id}
                  onClick={() => setActiveChannel(ch)}
                />
              ))
            )}
          </div>
        </div>

        {/* Chat area */}
        {!activeChannel ? (
          <div className="flex-1 flex items-center justify-center bg-muted/5">
            <EmptyState
              icon={<MessageCircle className="size-8 text-muted-foreground/50" />}
              title="Select a channel"
              description="Choose a channel from the left to start chatting."
            />
          </div>
        ) : (
          <div className="flex-1 flex flex-col min-w-0 bg-card">
            {/* Header */}
            <div className="px-5 py-3.5 border-b flex items-center justify-between bg-card z-10 shadow-sm">
              <div>
                <p className="font-semibold text-base">{activeChannel.name}</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {activeChannel.memberCount} member{activeChannel.memberCount !== 1 ? 's' : ''}
                </p>
              </div>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-muted/10">
              {msgLoading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className={`flex gap-3 ${i % 2 === 0 ? 'flex-row-reverse' : ''}`}>
                    <Skeleton className="size-8 rounded-full shrink-0" />
                    <Skeleton className="h-12 w-48 rounded-2xl" />
                  </div>
                ))
              ) : messages.length === 0 ? (
                <div className="h-full flex items-center justify-center">
                  <p className="text-center text-sm text-muted-foreground">
                    No messages yet. Start the conversation! 👋
                  </p>
                </div>
              ) : (
                messages.map((m) => <MessageBubble key={m.id} msg={m} />)
              )}
              <div ref={bottomRef} />
            </div>

            {/* Input */}
            <div className="p-4 border-t bg-card">
              <div className="flex items-end gap-2 max-w-4xl mx-auto">
                <Input
                  placeholder="Type a message…"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      send();
                    }
                  }}
                  className="flex-1"
                  autoComplete="off"
                />
                <IconButton
                  tooltip="Send message"
                  onClick={send}
                  disabled={sending || !text.trim()}
                  className="bg-primary text-primary-foreground hover:bg-primary/90 shrink-0 size-10"
                >
                  <Send className="size-4 ml-0.5" />
                </IconButton>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
