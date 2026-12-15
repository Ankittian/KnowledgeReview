"use client";

import { useMemo, useRef, useState } from "react";
import { X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type Person = { id: string; displayName: string; username: string };

/** Type-ahead user picker for a GET form: shows matching users as you type and submits the chosen id as `name`. */
export function UserCombobox({ id, name, people, defaultValue }: { id: string; name: string; people: Person[]; defaultValue?: string }) {
  const label = (p: Person) => `${p.displayName} (${p.username})`;
  const initial = people.find((p) => p.id === defaultValue);
  const [selected, setSelected] = useState<string>(initial?.id ?? "");
  const [text, setText] = useState(initial ? label(initial) : "");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const hidden = useRef<HTMLInputElement>(null);

  const matches = useMemo(() => {
    const q = text.trim().toLowerCase();
    const list = q && !selected ? people.filter((p) => p.displayName.toLowerCase().includes(q) || p.username.toLowerCase().includes(q)) : people;
    return list.slice(0, 50);
  }, [text, selected, people]);

  const submit = () => setTimeout(() => hidden.current?.form?.requestSubmit(), 0);
  const choose = (p: Person | null) => {
    setSelected(p?.id ?? "");
    setText(p ? label(p) : "");
    setOpen(false);
    submit();
  };

  return (
    <div
      className="relative"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) {
          setOpen(false);
          // Typed text that isn't a chosen user is discarded.
          if (!selected) setText("");
        }
      }}
    >
      <input ref={hidden} type="hidden" name={name} value={selected} />
      <Input
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        autoComplete="off"
        placeholder="Everyone"
        value={text}
        className="pr-8"
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setText(e.target.value);
          setSelected("");
          setActive(0);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setOpen(true);
            setActive((a) => Math.min(a + 1, matches.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => Math.max(a - 1, 0));
          } else if (e.key === "Enter" && open && matches[active]) {
            e.preventDefault();
            choose(matches[active]);
          } else if (e.key === "Escape") setOpen(false);
        }}
      />
      {(text || selected) && (
        <button type="button" aria-label="Clear user" className="absolute top-1/2 right-2 -translate-y-1/2 text-muted-foreground hover:text-foreground" onClick={() => { const had = selected; setText(""); setSelected(""); if (had) submit(); }}>
          <X className="size-4" />
        </button>
      )}
      {open && (
        <ul id={`${id}-list`} role="listbox" className="absolute z-50 mt-1 max-h-60 w-full overflow-auto rounded-md border bg-popover p-1 text-sm text-popover-foreground shadow-md">
          {matches.length === 0 ? (
            <li className="px-2 py-1.5 text-muted-foreground">No matching users</li>
          ) : (
            matches.map((p, i) => (
              <li
                key={p.id}
                role="option"
                aria-selected={p.id === selected}
                tabIndex={-1}
                className={cn("cursor-pointer rounded-sm px-2 py-1.5", i === active && "bg-accent text-accent-foreground")}
                onMouseEnter={() => setActive(i)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(p)}
              >
                {label(p)}
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
