"use client";

import { useActionState, useRef, useState } from "react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { assignToCategory, deleteCategory, updateCategory, type ActionResult } from "@/server/actions";
import { toInputValue } from "@/lib/money";

/** Inline "assigned" cell: saves when the value changes and the field loses focus. */
export function AssignInput({ categoryId, month, amount }: { categoryId: string; month: string; amount: number }) {
  const [state, action, pending] = useActionState<ActionResult, FormData>(assignToCategory, {});
  const formRef = useRef<HTMLFormElement>(null);
  const initial = toInputValue(amount);
  return (
    <form ref={formRef} action={action} className="inline-block">
      <input type="hidden" name="categoryId" value={categoryId} />
      <input type="hidden" name="month" value={month} />
      <input
        key={`${month}-${amount}`}
        name="amount"
        defaultValue={amount ? initial : ""}
        placeholder="0.00"
        inputMode="decimal"
        aria-label="Assigned"
        title={state.error}
        onBlur={(e) => {
          if ((e.target.value || "0.00") !== (amount ? initial : "0.00")) formRef.current?.requestSubmit();
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            (e.target as HTMLInputElement).blur();
          }
        }}
        className={`w-28 rounded border px-2 py-1 text-right text-sm tabular outline-none focus:border-emerald-600 ${
          state.error ? "border-red-400" : "border-transparent hover:border-stone-300"
        } ${pending ? "opacity-50" : ""}`}
      />
    </form>
  );
}

export function CategoryEditor({
  category,
}: {
  category: { id: string; name: string; monthlyTarget: number | null; hidden: boolean };
}) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <button onClick={() => setOpen(true)} className="text-xs text-stone-400 opacity-0 group-hover:opacity-100 hover:text-stone-700">
        Edit
      </button>
    );
  }
  return (
    <div className="mt-2 rounded-lg border border-stone-200 bg-stone-50 p-3">
      <ActionForm action={updateCategory} onSuccess={() => setOpen(false)} className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="id" value={category.id} />
        <div>
          <label className="label">Name</label>
          <input name="name" defaultValue={category.name} className="input w-48" />
        </div>
        <div>
          <label className="label">Monthly target</label>
          <input name="monthlyTarget" defaultValue={toInputValue(category.monthlyTarget)} inputMode="decimal" className="input w-28 tabular" />
        </div>
        <label className="flex items-center gap-1 pb-2 text-sm">
          <input type="checkbox" name="hidden" defaultChecked={category.hidden} /> Hidden
        </label>
        <SubmitButton>Save</SubmitButton>
        <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>
          Cancel
        </button>
      </ActionForm>
      <form
        action={deleteCategory}
        className="mt-2"
        onSubmit={(e) => {
          if (!window.confirm("Delete this category? Its transactions become uncategorized.")) e.preventDefault();
        }}
      >
        <input type="hidden" name="id" value={category.id} />
        <button className="text-xs text-red-600 hover:underline">Delete category</button>
      </form>
    </div>
  );
}
