"use client";

import { Button } from "@/components/ui/button";

export function PrintDocumentButton() {
  return <Button variant="outline" onClick={() => window.print()}>Print / save PDF</Button>;
}
