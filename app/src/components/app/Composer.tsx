"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { SendIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Single-line input with a send button; clears after submit. */
export function Composer({
  placeholder,
  label,
  onSubmit,
  leading,
}: {
  placeholder: string;
  label: string;
  onSubmit: (text: string) => unknown;
  leading?: ReactNode;
}) {
  const [value, setValue] = useState("");

  function submit(e: FormEvent) {
    e.preventDefault();
    const text = value.trim();
    if (!text) return;
    setValue("");
    void onSubmit(text);
  }

  return (
    <form onSubmit={submit} className="flex items-center gap-2">
      {leading}
      <Input
        aria-label={label}
        placeholder={placeholder}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        className="h-10"
      />
      <Button type="submit" size="icon" aria-label="Надіслати" className="size-10 shrink-0">
        <SendIcon />
      </Button>
    </form>
  );
}
