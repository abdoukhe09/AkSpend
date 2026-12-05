import { execFile } from "node:child_process";
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import {
  parseStatementText,
  type StatementBank,
  type StatementExtraction,
} from "./statement-parser";

const execFileAsync = promisify(execFile);
const MAX_PDF_PAGES = 20;
const MAX_OCR_PAGES = 8;
const MAX_TEXT_BYTES = 8 * 1024 * 1024;

export class StatementPdfError extends Error {
  status: number;

  constructor(message: string, status = 422) {
    super(message);
    this.name = "StatementPdfError";
    this.status = status;
  }
}

async function runTextCommand(
  command: string,
  args: string[],
  timeout = 20_000,
): Promise<string> {
  try {
    const result = await execFileAsync(command, args, {
      encoding: "utf8",
      timeout,
      maxBuffer: MAX_TEXT_BYTES,
    });
    return result.stdout;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes("ENOENT")) {
      throw new StatementPdfError(
        `The ${command} PDF tool is unavailable on the server. Try a text-based PDF or contact support.`,
      );
    }
    if (message.toLowerCase().includes("timeout")) {
      throw new StatementPdfError("PDF processing took too long. Try a smaller statement.");
    }
    throw new StatementPdfError(`The PDF could not be processed: ${message}`);
  }
}

function getPageCount(info: string): number | null {
  const match = info.match(/^Pages:\s*(\d+)\s*$/mi);
  return match ? Number(match[1]) : null;
}

async function extractWithOcr(
  pdfPath: string,
  directory: string,
  pageCount: number,
): Promise<string> {
  if (pageCount > MAX_OCR_PAGES) {
    throw new StatementPdfError(
      `This scanned PDF has ${pageCount} pages. OCR currently supports up to ${MAX_OCR_PAGES} pages at a time.`,
    );
  }

  const prefix = path.join(directory, "page");
  await runTextCommand(
    "pdftoppm",
    ["-f", "1", "-l", String(pageCount), "-png", "-r", "150", pdfPath, prefix],
    30_000,
  );

  const images = (await readdir(directory))
    .filter((name) => /^page-\d+\.png$/i.test(name))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  if (!images.length) {
    throw new StatementPdfError("The scanned PDF could not be converted for OCR.");
  }

  const pages: string[] = [];
  for (const image of images) {
    pages.push(
      await runTextCommand(
        "tesseract",
        [path.join(directory, image), "stdout", "-l", "spa+eng", "--psm", "6"],
        30_000,
      ),
    );
  }
  return pages.join("\n");
}

export async function extractStatementPdf(
  buffer: Buffer,
  bank: StatementBank,
): Promise<StatementExtraction> {
  if (buffer.length < 8 || buffer.subarray(0, 5).toString("ascii") !== "%PDF-") {
    throw new StatementPdfError("This file is not a readable PDF.", 400);
  }

  const directory = await mkdtemp(path.join(tmpdir(), "akspend-statement-"));
  const pdfPath = path.join(directory, "statement.pdf");
  try {
    await writeFile(pdfPath, buffer, { flag: "wx" });
    const info = await runTextCommand("pdfinfo", [pdfPath], 10_000);
    const pageCount = getPageCount(info);
    if (pageCount === null || pageCount < 1) {
      throw new StatementPdfError("The PDF page count could not be read.");
    }
    if (pageCount > MAX_PDF_PAGES) {
      throw new StatementPdfError(
        `This PDF has ${pageCount} pages. Statement import supports up to ${MAX_PDF_PAGES} pages.`,
      );
    }

    const text = await runTextCommand("pdftotext", ["-layout", pdfPath, "-"]);
    let extractionText = text;
    let extractionMethod: "text" | "ocr" = "text";
    if (text.replace(/\s/g, "").length < 40) {
      extractionText = await extractWithOcr(pdfPath, directory, pageCount);
      extractionMethod = "ocr";
    }
    if (!extractionText.trim()) {
      throw new StatementPdfError(
        "No readable text was found, even after OCR. Try a clearer scan or enter the transactions manually.",
      );
    }

    return parseStatementText(bank, extractionText, extractionMethod);
  } finally {
    await rm(directory, { recursive: true, force: true }).catch(() => undefined);
  }
}
