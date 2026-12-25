"use client";

import { SyncStatus } from "@/components/staff/sync-status";
import { useEditor } from "./editor-context";

// G-23 কোর্সের লেখা কোথায় আছে
export function SaveStatus({ onOpenConflict }: { onOpenConflict: () => void }) {
  const { saver, state, view } = useEditor();
  return (
    <SyncStatus
      sync={state.sync}
      isSending={state.sending}
      // এক সেকেন্ডের অপেক্ষাটাও "জমা হচ্ছে": তখনো পুরোটা জমা হয়নি
      isSaving={state.sending || Object.values(view.dirty).includes(true)}
      isHeld={Object.values(view.held).includes(true)}
      isWaiting={view.waiting}
      onRetry={() => void saver.save()}
      onOpenConflict={onOpenConflict}
    />
  );
}
