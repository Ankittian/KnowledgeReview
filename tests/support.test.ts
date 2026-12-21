import { afterEach, describe, expect, it, vi } from "vitest";
import { buildContext, clean, ticketFields, ticketTitle } from "@/lib/support/context";
import { filesOf, flatten, getTicket, isDocNo, TicketError } from "@/lib/support/ticket";
import { loadAttachments } from "@/lib/support/attachments";
import { buildSystemPrompt, withTicket } from "@/lib/chat/prompts";

const summary = {
  TicketNo: 20455,
  "Ticket No": "211226001",
  IssueSubject: "Cannot save invoice",
  IssueDescription: "<p>Error \"Place of supply is required\". Call 9004253457 or mail a@b.com</p><p>Regards,<br>Ravi</p>",
  ModuleName: "Purchase",
  CompanyName: "KRPL",
  AssignToName: "Rishabh",
  StatusName: "In Progress",
};
const detail = {
  Table: [{ TicketNo: 20455, CustomerName: "Kajay Remedies", FormName: "Supplier Invoice" }],
  Table1: [{ DocName: "error.png", Path: "https://api.forceintellect.com/files/error.png", DocSize: 1234 }],
  Table3: [{ ContactPersonName: "Vinod", ContactPersonEmail: "it@x.com" }],
};

describe("ticket context", () => {
  it("flattens detail tables and keeps attachment rows apart", () => {
    const t = flatten(summary, detail);
    expect(t.FormName).toBe("Supplier Invoice");
    expect(filesOf(t)).toEqual([{ name: "error.png", url: "https://api.forceintellect.com/files/error.png", size: 1234 }]);
  });

  it("sends only allowlisted fields and masks contact details", () => {
    const ctx = buildContext(flatten(summary, detail));
    expect(ctx).toContain("subject: Cannot save invoice");
    expect(ctx).toContain("screen: Supplier Invoice");
    expect(ctx).toContain("[phone]");
    expect(ctx).toContain("[email]");
    expect(ctx).toContain("attachments");
    for (const secret of ["KRPL", "Rishabh", "Kajay", "Vinod", "it@x.com", "9004253457"]) expect(ctx).not.toContain(secret);
  });

  it("strips quoted replies and signatures", () => {
    expect(clean("Fix it\nOn Mon, 21 Dec 2026 at 10:02, Support wrote:\n> old")).toBe("Fix it");
    expect(clean("Please check\nRegards,\nRavi")).toBe("Please check");
  });

  it("titles a chat with the number and subject", () => {
    expect(ticketTitle(flatten(summary, detail), "211226001")).toBe("Ticket 211226001 · Cannot save invoice");
    expect(ticketTitle({}, "211226001")).toBe("Ticket 211226001");
  });

  it("turns the pinned text into card rows without anything extra", () => {
    const rows = ticketFields(buildContext(flatten(summary, detail)));
    expect(rows.find((r) => r.label === "Ticket")?.value).toBe("211226001");
    expect(rows.find((r) => r.label === "Screen")?.value).toBe("Supplier Invoice");
    expect(rows.find((r) => r.label === "Description")?.value).toContain("[phone]");
    expect(rows.map((r) => r.label)).not.toContain("attachments");
  });

  it("accepts digits only as a document number", () => {
    expect(isDocNo("211226001")).toBe(true);
    for (const bad of ["", "12", "21a226001", "../etc", "1 2"]) expect(isDocNo(bad)).toBe(false);
  });
});

describe("support prompt", () => {
  it("uses the ticket instruction instead of the answer style", () => {
    expect(buildSystemPrompt("technical", "quick", true)).toContain("Support ticket mode");
    expect(buildSystemPrompt("technical", "quick", true)).not.toContain("Answer style: QUICK");
    expect(buildSystemPrompt("technical", "quick")).not.toContain("Support ticket mode");
  });
  it("puts the ticket before the question", () => {
    expect(withTicket("<ticket>x</ticket>", "Why?")).toBe("<ticket>x</ticket>\n\nWhy?");
  });
});

describe("portal fetch", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    (globalThis as { __kr_fi_token?: string | null }).__kr_fi_token = null;
  });

  const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

  it("logs in, searches, loads detail and retries once on 401", async () => {
    vi.stubEnv("FI_LOGIN_ID", "svc");
    vi.stubEnv("FI_PASSWORD", "pw");
    const calls: string[] = [];
    let searches = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        calls.push(String(url).split("/api/")[1]);
        if (String(url).endsWith("LoginSelect")) return reply({ Token: "tok" });
        if (String(url).endsWith("SPTKSearchData")) return ++searches === 1 ? reply({}, 401) : reply({ Table: [{ ...summary, DocNoYearly: "211226001" }] });
        return reply(detail);
      }),
    );
    const t = await getTicket("211226001");
    expect(t.IssueSubject).toBe("Cannot save invoice");
    expect(calls).toEqual(["Security/LoginSelect", "Ticket/SPTKSearchData", "Security/LoginSelect", "Ticket/SPTKSearchData", "Ticket/SPTKLoadData"]);
  });

  it("reports a missing ticket and a missing login", async () => {
    vi.stubEnv("FI_LOGIN_ID", "");
    await expect(getTicket("211226001")).rejects.toMatchObject({ code: "not_configured" });
    vi.stubEnv("FI_LOGIN_ID", "svc");
    vi.stubEnv("FI_PASSWORD", "pw");
    vi.stubGlobal("fetch", vi.fn(async (url: string) => (String(url).endsWith("LoginSelect") ? reply({ Token: "t" }) : reply({ Table: [] }))));
    await expect(getTicket("1")).rejects.toBeInstanceOf(TicketError);
  });
});

describe("attachments", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("downloads only images and PDFs from the portal host over https", async () => {
    const pdf = new TextEncoder().encode("%PDF-1.4 x");
    const fetchMock = vi.fn(async (u: URL) => new Response(String(u).endsWith(".pdf") ? pdf : new Uint8Array([1, 2, 3])));
    vi.stubGlobal("fetch", fetchMock);
    const out = await loadAttachments([
      { name: "a.png", url: "https://api.forceintellect.com/f/a.png" },
      { name: "b.png", url: "https://evil.example/b.png" },
      { name: "c.png", url: "http://api.forceintellect.com/c.png" },
      { name: "d.pdf", url: "https://api.forceintellect.com/d.pdf" },
      { name: "e.xlsx", url: "https://api.forceintellect.com/e.xlsx" },
      { name: "f.docx", url: "https://api.forceintellect.com/f.docx" },
    ]);
    expect(out.map((o) => [o.kind, o.mediaType])).toEqual([["image", "image/png"], ["pdf", "application/pdf"]]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("skips a .pdf that is not a PDF", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<html>")));
    expect(await loadAttachments([{ name: "x.pdf", url: "https://api.forceintellect.com/x.pdf" }])).toEqual([]);
  });
});
