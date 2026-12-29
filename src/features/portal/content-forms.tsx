"use client";

import { unstable_rethrow } from "next/navigation";
import { createContext, useContext, useId, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ChevronDown, Eye, EyeOff, Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { describedBy, Field, inputClasses } from "@/components/ui/form";
import { cn } from "@/lib/cn";
import {
  createStarterStructureAction,
  moveItemAction,
  removeItemAction,
  saveAnnouncementAction,
  saveBatchAction,
  saveLessonAction,
  saveMaterialAction,
  saveModuleAction,
  setPublishedAction,
  type SaveState,
} from "./content-actions";
import { CATEGORY_LABELS, MATERIAL_CATEGORIES, MAX_FILE_BYTES, type ContentType, type MaterialCategory, type MaterialSource, type RemovableType } from "./content-types";

/** Lets a form close the panel it was opened in once it has saved. */
const ClosePanel = createContext<(() => void) | null>(null);

/** Runs a server action. If the connection fails, says so and leaves everything on screen as it was. */
function useServerAction() {
  const [pending, start] = useTransition();
  const [state, setState] = useState<SaveState>({});
  const run = (action: () => Promise<SaveState>, onDone?: () => void) => {
    setState({});
    start(async () => {
      let result: SaveState;
      try {
        result = await action();
      } catch (err) {
        unstable_rethrow(err);
        result = { error: "This could not be saved. Check your internet connection and try again. Nothing on this page was lost." };
      }
      setState(result);
      if (result.ok) onDone?.();
    });
  };
  return { pending, state, setState, run };
}

type FormProps = {
  save: (formData: FormData) => Promise<SaveState>;
  label: string;
  check?: (formData: FormData) => SaveState | null;
  children: (errors: Record<string, string>, id: (name: string) => string) => ReactNode;
};

/** Submitted by hand, not through `action`: React clears a form after an action, even when saving failed. */
function SaveForm({ save, label, check, children }: FormProps) {
  const { pending, state, setState, run } = useServerAction();
  const close = useContext(ClosePanel);
  const prefix = useId();
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;
    const formData = new FormData(e.currentTarget);
    const problem = check?.(formData);
    if (problem) return setState(problem);
    run(() => save(formData), close ?? undefined);
  };
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {children(state.fieldErrors ?? {}, (name) => `${prefix}-${name}`)}
      {state.error && <p role="alert" className="text-sm font-medium text-red-600">{state.error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
          {pending ? "Saving…" : label}
        </Button>
        {close && (
          <Button type="button" size="sm" variant="ghost" onClick={close} disabled={pending}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}

/** A button that opens a form for adding something new. */
export function AddPanel({ label, children, primary }: { label: string; children: ReactNode; primary?: boolean }) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <Button type="button" size="sm" variant={primary ? "primary" : "secondary"} onClick={() => setOpen(true)}>
        <Plus className="size-4" aria-hidden /> {label}
      </Button>
    );
  }
  return (
    <div className="w-full rounded-(--radius-control) border border-brand-200 bg-surface p-4">
      <p className="mb-4 text-sm font-bold text-ink-950">{label}</p>
      <ClosePanel.Provider value={() => setOpen(false)}>{children}</ClosePanel.Provider>
    </div>
  );
}

const iconButton = "inline-flex size-10 items-center justify-center rounded-(--radius-control) text-ink-600 hover:bg-ink-100 hover:text-ink-950 disabled:pointer-events-none disabled:opacity-30 sm:size-9";

/** One module, lesson, item, announcement or batch, with its buttons and (when opened) its edit form. */
export function ContentItem({
  programmeId,
  type,
  id,
  title,
  published,
  hiddenBy,
  first,
  last,
  badge,
  meta,
  form,
  removeNote,
  children,
  className,
}: {
  programmeId: string;
  type: RemovableType;
  id: string;
  title: string;
  /** Left out for announcements and batches, which are always shown. */
  published?: boolean;
  /** Set when something this sits in is hidden, so students can't see it either way. */
  hiddenBy?: "module" | "lesson";
  first?: boolean;
  last?: boolean;
  badge?: ReactNode;
  meta?: ReactNode;
  form: ReactNode;
  removeNote?: string;
  children?: ReactNode;
  className?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [open, setOpen] = useState(false);
  const { pending, state, run } = useServerAction();
  const canArrange = published !== undefined;
  const arrange = type as ContentType;
  const heading = <span dir="auto" className="min-w-0 break-words">{title}</span>;

  return (
    <div className={className}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            {children ? (
              <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex min-h-9 min-w-0 items-center gap-1.5 text-left font-bold text-ink-950 hover:text-brand-700">
                <ChevronDown className={cn("size-4 shrink-0 transition-transform", !open && "-rotate-90")} aria-hidden />
                {heading}
              </button>
            ) : (
              <p className="flex min-w-0 font-semibold text-ink-900">{heading}</p>
            )}
            {badge}
            {canArrange && (
              <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset", published && !hiddenBy ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : "bg-ink-100 text-ink-600 ring-ink-200")}>
                {!published ? "Hidden" : hiddenBy ? `Hidden with its ${hiddenBy}` : "Shown to students"}
              </span>
            )}
          </div>
          {meta && <div className="mt-0.5 text-sm break-words text-ink-600">{meta}</div>}
        </div>
        <div className="flex shrink-0 flex-wrap items-center">
          {pending && <Loader2 className="mr-1 size-4 animate-spin text-ink-500" aria-label="Saving" />}
          {canArrange && (
            <>
              <button type="button" className={iconButton} disabled={pending} aria-label={`${published ? "Hide" : "Show"} ${title}`} title={published ? "Hide from students" : "Show to students"} onClick={() => run(() => setPublishedAction(programmeId, arrange, id, !published))}>
                {published ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
              </button>
              <button type="button" className={iconButton} disabled={pending || first} aria-label={`Move ${title} up`} title="Move up" onClick={() => run(() => moveItemAction(programmeId, arrange, id, "up"))}>
                <ArrowUp className="size-4" aria-hidden />
              </button>
              <button type="button" className={iconButton} disabled={pending || last} aria-label={`Move ${title} down`} title="Move down" onClick={() => run(() => moveItemAction(programmeId, arrange, id, "down"))}>
                <ArrowDown className="size-4" aria-hidden />
              </button>
            </>
          )}
          <button type="button" className={iconButton} aria-label={`${editing ? "Close" : "Edit"} ${title}`} title={editing ? "Close without saving" : "Edit"} onClick={() => setEditing((v) => !v)}>
            {editing ? <X className="size-4" aria-hidden /> : <Pencil className="size-4" aria-hidden />}
          </button>
          <button
            type="button"
            className={cn(iconButton, "hover:bg-red-50 hover:text-red-700")}
            disabled={pending}
            aria-label={`Remove ${title}`}
            title="Remove"
            onClick={() => {
              if (window.confirm(`Remove “${title}” for good? This cannot be undone.${removeNote ? ` ${removeNote}` : ""}`)) run(() => removeItemAction(programmeId, type, id));
            }}
          >
            <Trash2 className="size-4" aria-hidden />
          </button>
        </div>
      </div>
      {state.error && <p role="alert" className="mt-2 text-sm font-medium text-red-600">{state.error}</p>}
      {editing && (
        <div className="mt-3 rounded-(--radius-control) border border-brand-200 bg-surface p-4">
          <ClosePanel.Provider value={() => setEditing(false)}>{form}</ClosePanel.Provider>
        </div>
      )}
      {children && open && <div className="mt-3">{children}</div>}
    </div>
  );
}

export function StarterStructureButton({ programmeId }: { programmeId: string }) {
  const { pending, state, run } = useServerAction();
  return (
    <div>
      <Button type="button" disabled={pending} onClick={() => run(() => createStarterStructureAction(programmeId))} className="h-auto min-h-11 py-2 whitespace-normal">
        {pending ? <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden /> : <Plus className="size-4 shrink-0" aria-hidden />}
        Create the 10 course modules with placeholders
      </Button>
      {state.error && <p role="alert" className="mt-2 text-sm font-medium text-red-600">{state.error}</p>}
    </div>
  );
}

// --- Forms -----------------------------------------------------------------------

const area = (error?: string) => cn(inputClasses(!!error), "resize-y py-2.5");
const input = (error?: string) => cn(inputClasses(!!error), "py-2.5");
const FORMATTING = "Formatting: ## Heading, **bold**, - list item, [link text](https://…). Leave empty to add it later.";

export function ModuleForm({ programmeId, item }: { programmeId: string; item?: { id: string; title: string; description: string | null } }) {
  return (
    <SaveForm label={item ? "Save module" : "Add module"} save={(fd) => saveModuleAction(programmeId, item?.id ?? null, fd)}>
      {(err, id) => (
        <>
          <Field id={id("title")} label="Module title" error={err.title}>
            <input id={id("title")} name="title" dir="auto" required maxLength={150} defaultValue={item?.title} aria-invalid={!!err.title} aria-describedby={describedBy(id("title"), { error: !!err.title })} className={input(err.title)} />
          </Field>
          <Field id={id("description")} label="Introduction" optional error={err.description}>
            <textarea id={id("description")} name="description" dir="auto" rows={3} maxLength={5000} defaultValue={item?.description ?? ""} className={area(err.description)} />
          </Field>
        </>
      )}
    </SaveForm>
  );
}

type Option = { id: string; title: string };

export function LessonForm({
  programmeId,
  modules,
  moduleId,
  item,
}: {
  programmeId: string;
  modules: Option[];
  moduleId: string;
  item?: { id: string; title: string; summary: string | null; body: string | null };
}) {
  return (
    <SaveForm label={item ? "Save lesson" : "Add lesson"} save={(fd) => saveLessonAction(programmeId, item?.id ?? null, fd)}>
      {(err, id) => (
        <>
          <Field id={id("title")} label="Lesson title" error={err.title}>
            <input id={id("title")} name="title" dir="auto" required maxLength={150} defaultValue={item?.title} aria-invalid={!!err.title} aria-describedby={describedBy(id("title"), { error: !!err.title })} className={input(err.title)} />
          </Field>
          <Field id={id("summary")} label="Short summary" optional error={err.summary}>
            <input id={id("summary")} name="summary" dir="auto" maxLength={500} defaultValue={item?.summary ?? ""} className={input(err.summary)} />
          </Field>
          <Field id={id("body")} label="Lesson text" optional hint={FORMATTING} error={err.body}>
            <textarea id={id("body")} name="body" dir="auto" rows={10} maxLength={50_000} defaultValue={item?.body ?? ""} aria-describedby={describedBy(id("body"), { hint: true, error: !!err.body })} className={area(err.body)} />
          </Field>
          <Field id={id("moduleId")} label="Module" error={err.moduleId}>
            <select id={id("moduleId")} name="moduleId" defaultValue={moduleId} className={input(err.moduleId)}>
              {modules.map((m) => (
                <option key={m.id} value={m.id}>{m.title}</option>
              ))}
            </select>
          </Field>
        </>
      )}
    </SaveForm>
  );
}

const SOURCE_LABELS: Record<MaterialSource, string> = { TEXT: "Write it here", FILE: "Upload a file", LINK: "Add a link" };

export function MaterialForm({
  programmeId,
  places,
  place,
  accept,
  item,
}: {
  programmeId: string;
  places: Array<Option & { lessons: Option[] }>;
  place: string;
  accept: string;
  item?: { id: string; title: string; category: MaterialCategory; source: MaterialSource; description: string | null; url: string | null; body: string | null; fileName: string | null };
}) {
  const [source, setSource] = useState<MaterialSource>(item?.source ?? "FILE");
  const check = (fd: FormData): SaveState | null => {
    const file = fd.get("file");
    if (!(file instanceof File) || file.size <= MAX_FILE_BYTES) return null;
    const error = "Files must be 4 MB or smaller. Add videos and large files as links instead.";
    return { error, fieldErrors: { file: error } };
  };
  return (
    <SaveForm label={item ? "Save item" : "Add item"} check={check} save={(fd) => saveMaterialAction(programmeId, item?.id ?? null, fd)}>
      {(err, id) => (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id={id("title")} label="Title" error={err.title}>
              <input id={id("title")} name="title" dir="auto" required maxLength={150} defaultValue={item?.title} aria-invalid={!!err.title} aria-describedby={describedBy(id("title"), { error: !!err.title })} className={input(err.title)} />
            </Field>
            <Field id={id("category")} label="What is it?" error={err.category}>
              <select id={id("category")} name="category" defaultValue={item?.category ?? "NOTES"} className={input(err.category)}>
                {MATERIAL_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>
                ))}
              </select>
            </Field>
          </div>
          <Field id={id("place")} label="Where does it belong?" error={err.place}>
            <select id={id("place")} name="place" defaultValue={place} className={input(err.place)}>
              <option value="">Whole course (general materials)</option>
              {places.map((m) => (
                <optgroup key={m.id} label={m.title}>
                  <option value={`module:${m.id}`}>{m.title} (whole module)</option>
                  {m.lessons.map((l) => (
                    <option key={l.id} value={`lesson:${l.id}`}>{l.title}</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </Field>
          <fieldset>
            <legend className="text-sm font-semibold text-ink-800">Content</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {(Object.keys(SOURCE_LABELS) as MaterialSource[]).map((value) => (
                <label key={value} className={cn("cursor-pointer rounded-full px-3.5 py-2 text-sm font-medium ring-1 ring-inset has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand-600", source === value ? "bg-brand-600 text-on-brand ring-brand-600" : "text-ink-700 ring-ink-200")}>
                  <input type="radio" name="source" value={value} checked={source === value} onChange={() => setSource(value)} className="sr-only" />
                  {SOURCE_LABELS[value]}
                </label>
              ))}
            </div>
          </fieldset>
          {source === "TEXT" && (
            <Field id={id("body")} label="Text" optional hint={FORMATTING} error={err.body}>
              <textarea id={id("body")} name="body" dir="auto" rows={8} maxLength={50_000} defaultValue={item?.body ?? ""} aria-describedby={describedBy(id("body"), { hint: true, error: !!err.body })} className={area(err.body)} />
            </Field>
          )}
          {source === "FILE" && (
            <Field
              id={id("file")}
              label={item?.fileName ? "Replace the file" : "File"}
              optional
              hint={`${item?.fileName ? `Current file: ${item.fileName}. Leave empty to keep it. ` : "Leave empty to add it later. "}PDF, Word, PowerPoint, Excel, ZIP, PNG, JPG, text, Markdown, CSV or JSON, up to 4 MB.`}
              error={err.file}
            >
              <input id={id("file")} name="file" type="file" accept={accept} aria-describedby={describedBy(id("file"), { hint: true, error: !!err.file })} className="block w-full text-sm text-ink-700 file:mr-3 file:rounded-lg file:border-0 file:bg-ink-100 file:px-3 file:py-2 file:font-semibold" />
            </Field>
          )}
          {source === "LINK" && (
            <Field id={id("url")} label="Web address" optional hint="For videos, use an unlisted YouTube link or a shared Google Drive link. Leave empty to add it later." error={err.url}>
              <input id={id("url")} name="url" type="url" maxLength={1000} placeholder="https://…" defaultValue={item?.url ?? ""} aria-describedby={describedBy(id("url"), { hint: true, error: !!err.url })} className={input(err.url)} />
            </Field>
          )}
          {item?.fileName && source !== "FILE" && <p className="text-sm font-medium text-amber-800">Saving removes the current file ({item.fileName}).</p>}
          <Field id={id("description")} label="Short description" optional error={err.description}>
            <textarea id={id("description")} name="description" dir="auto" rows={2} maxLength={1000} defaultValue={item?.description ?? ""} className={area(err.description)} />
          </Field>
        </>
      )}
    </SaveForm>
  );
}

export function AnnouncementForm({ programmeId, item }: { programmeId: string; item?: { id: string; title: string; body: string } }) {
  return (
    <SaveForm label={item ? "Save announcement" : "Post announcement"} save={(fd) => saveAnnouncementAction(programmeId, item?.id ?? null, fd)}>
      {(err, id) => (
        <>
          <Field id={id("title")} label="Title" error={err.title}>
            <input id={id("title")} name="title" dir="auto" required maxLength={150} defaultValue={item?.title} className={input(err.title)} />
          </Field>
          <Field id={id("body")} label="Announcement" error={err.body}>
            <textarea id={id("body")} name="body" dir="auto" required rows={4} maxLength={5000} defaultValue={item?.body} className={area(err.body)} />
          </Field>
        </>
      )}
    </SaveForm>
  );
}

export function BatchForm({ programmeId, item }: { programmeId: string; item?: { id: string; name: string; startsOn: string; endsOn: string; schedule: string | null; notes: string | null } }) {
  return (
    <SaveForm label={item ? "Save batch" : "Add batch"} save={(fd) => saveBatchAction(programmeId, item?.id ?? null, fd)}>
      {(err, id) => (
        <>
          <Field id={id("name")} label="Batch name" error={err.name}>
            <input id={id("name")} name="name" dir="auto" required maxLength={100} defaultValue={item?.name} className={input(err.name)} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1">
            <Field id={id("startsOn")} label="First class" optional error={err.startsOn}>
              <input id={id("startsOn")} name="startsOn" type="date" defaultValue={item?.startsOn} className={input(err.startsOn)} />
            </Field>
            <Field id={id("endsOn")} label="Last class" optional error={err.endsOn}>
              <input id={id("endsOn")} name="endsOn" type="date" defaultValue={item?.endsOn} className={input(err.endsOn)} />
            </Field>
          </div>
          <Field id={id("schedule")} label="Class days and times" optional error={err.schedule}>
            <input id={id("schedule")} name="schedule" maxLength={200} defaultValue={item?.schedule ?? ""} className={input(err.schedule)} />
          </Field>
          <Field id={id("notes")} label="Notes for students" optional error={err.notes}>
            <textarea id={id("notes")} name="notes" dir="auto" rows={2} maxLength={1000} defaultValue={item?.notes ?? ""} className={area(err.notes)} />
          </Field>
        </>
      )}
    </SaveForm>
  );
}
