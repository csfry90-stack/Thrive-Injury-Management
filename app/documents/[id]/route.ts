import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Opens a document through a short-lived link, after checking access and
// recording the download. Employers can only reach documents Thrive shared.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: doc } = await supabase.from("documents").select("id, case_id, storage_path").eq("id", id).maybeSingle();
  if (!doc) return new NextResponse("Document not found", { status: 404 });
  const { data, error } = await supabase.storage.from("case-documents").createSignedUrl(doc.storage_path, 60);
  if (error || !data) return new NextResponse("This document's file isn't available.", { status: 404 });
  await supabase.rpc("log_access", { p_action: "download_document", p_case: doc.case_id, p_document: doc.id });
  return NextResponse.redirect(data.signedUrl, { headers: { "Cache-Control": "no-store" } });
}
