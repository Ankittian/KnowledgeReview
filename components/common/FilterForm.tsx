"use client";

/** A GET filter form that re-runs the search as soon as one of the named fields changes. The submit button stays for keyboards and no-JS. */
export function FilterForm({ autoSubmit, onChange, ...rest }: { autoSubmit: string[] } & React.FormHTMLAttributes<HTMLFormElement>) {
  return (
    <form
      {...rest}
      onChange={(e) => {
        onChange?.(e);
        const name = (e.target as unknown as HTMLInputElement).name;
        if (name && autoSubmit.includes(name)) e.currentTarget.requestSubmit();
      }}
    />
  );
}
