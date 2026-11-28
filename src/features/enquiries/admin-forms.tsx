"use client";

import { useActionState, useEffect, useRef } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { inputClasses } from "@/components/ui/form";
import { cn } from "@/lib/cn";
import { addEnquiryNoteAction, updateEnquiryAction, type EnquiryActionState } from "./actions";

const STATUSES = [
  { value: "NEW", label: "New" },
  { value: "IN_PROGRESS", label: "In progress" },
  { value: "RESOLVED", label: "Resolved" },
  { value: "CLOSED", label: "Closed" },
];

function Feedback({ state, success }: { state: EnquiryActionState; success?: string }) {
  if (state.error) return <p role="alert" className="mt-2 text-sm font-medium text-red-600">{state.error}</p>;
  if (state.ok && success) return <p role="status" className="mt-2 text-sm font-medium text-emerald-700">{success}</p>;
  return null;
}

export function EnquiryUpdateForm({ id, status, assignedToId, staff }: { id: string; status: string; assignedToId: string | null; staff: Array<{ id: string; name: string }> }) {
  const [state, action, pending] = useActionState<EnquiryActionState, FormData>(updateEnquiryAction.bind(null, id), {});
  return (
    <form action={action} className="space-y-3">
      <label className="block text-sm font-semibold text-ink-800">
        Status
        <select name="status" defaultValue={status} key={status} className={cn(inputClasses(), "mt-2 py-2.5")}>
          {STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm font-semibold text-ink-800">
        Assigned to
        <select name="assignedToId" defaultValue={assignedToId ?? ""} key={assignedToId ?? ""} className={cn(inputClasses(), "mt-2 py-2.5")}>
          <option value="">Nobody yet</option>
          {staff.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
      <Button type="submit" variant="secondary" disabled={pending}>
        {pending && <Loader2 className="size-4 animate-spin" aria-hidden />} Save
      </Button>
      <Feedback state={state} success="Saved." />
    </form>
  );
}

export function EnquiryNoteForm({ id }: { id: string }) {
  const [state, action, pending] = useActionState<EnquiryActionState, FormData>(addEnquiryNoteAction.bind(null, id), {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) ref.current?.reset();
  }, [state]);
  return (
    <form ref={ref} action={action} className="space-y-3">
      <div className="flex flex-wrap gap-4 text-sm">
        <label className="flex items-center gap-2">
          <input type="radio" name="kind" value="RESPONSE" defaultChecked /> Reply given to the student
        </label>
        <label className="flex items-center gap-2">
          <input type="radio" name="kind" value="NOTE" /> Internal note
        </label>
      </div>
      <label htmlFor="enquiry-note" className="sr-only">
        Text
      </label>
      <textarea
        id="enquiry-note"
        name="body"
        rows={3}
        maxLength={2000}
        required
        placeholder="e.g. Replied on WhatsApp: new code sent to the correct Gmail address."
        className={cn(inputClasses(!!state.error), "resize-y")}
      />
      <Button type="submit" size="sm" disabled={pending}>
        {pending && <Loader2 className="size-4 animate-spin" aria-hidden />} Add to record
      </Button>
      <Feedback state={state} />
      <p className="text-xs text-ink-500">This records what was said. It does not send a message — reply by email or WhatsApp yourself.</p>
    </form>
  );
}
