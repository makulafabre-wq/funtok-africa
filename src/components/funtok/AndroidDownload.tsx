import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";

export function AndroidDownload() {
  return (
    <Button asChild variant="outline" className="h-auto min-h-12 w-full gap-2 whitespace-normal py-3 text-center">
      <a href="https://github.com/makulafabre-wq/funlite/releases/latest/download/Streamy.apk" target="_blank" rel="noopener noreferrer">
        <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
        Download Streamy for Android
      </a>
    </Button>
  );
}