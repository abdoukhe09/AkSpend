import { Router, type IRouter } from "express";
import multer from "multer";
import { extractStatementPdf, StatementPdfError } from "../lib/statement-pdf";
import type { StatementBank } from "../lib/statement-parser";

const router: IRouter = Router();
const requestsByAddress = new Map<string, { count: number; windowStart: number }>();
const REQUEST_WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 20;
const MAX_FILE_SIZE = 16 * 1024 * 1024;
const supportedBanks = new Set<StatementBank>(["santander", "n26", "revolut"]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE, files: 1, fields: 1 },
});

function isStatementBank(value: unknown): value is StatementBank {
  return typeof value === "string" && supportedBanks.has(value as StatementBank);
}

router.post("/statements/extract", (req, res) => {
  const now = Date.now();
  const address = req.ip || "unknown";
  const current = requestsByAddress.get(address);
  if (current && now - current.windowStart < REQUEST_WINDOW_MS) {
    if (current.count >= MAX_REQUESTS_PER_WINDOW) {
      res.status(429).json({
        message: "Too many statement uploads. Wait a few minutes and try again.",
      });
      return;
    }
    current.count += 1;
  } else {
    requestsByAddress.set(address, { count: 1, windowStart: now });
  }

  upload.single("file")(req, res, (uploadError: unknown) => {
    if (uploadError) {
      if (
        uploadError instanceof multer.MulterError &&
        uploadError.code === "LIMIT_FILE_SIZE"
      ) {
        res.status(413).json({
          message: `PDFs must be smaller than ${Math.floor(MAX_FILE_SIZE / (1024 * 1024))} MB.`,
        });
        return;
      }
      res.status(400).json({ message: "Choose one PDF statement to import." });
      return;
    }

    const bank = req.body?.bank;
    if (!isStatementBank(bank)) {
      res.status(400).json({
        message: "Choose a Santander, N26, or Revolut account before importing.",
      });
      return;
    }
    if (!req.file) {
      res.status(400).json({ message: "Choose a PDF statement to import." });
      return;
    }
    if (
      req.file.mimetype !== "application/pdf" &&
      !req.file.originalname.toLowerCase().endsWith(".pdf")
    ) {
      res.status(400).json({ message: "Only PDF statements are supported." });
      return;
    }

    void extractStatementPdf(req.file.buffer, bank)
      .then((result) => res.status(200).json(result))
      .catch((error: unknown) => {
        if (error instanceof StatementPdfError) {
          res.status(error.status).json({ message: error.message });
          return;
        }
        res.status(422).json({
          message: "The statement could not be read. Try another PDF or enter the rows manually.",
        });
      });
  });
});

export default router;
