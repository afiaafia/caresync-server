import assert from "node:assert/strict";
import test from "node:test";

import { AppError } from "../src/lib/errors.js";
import {
  identifyUpload,
  MAX_UPLOAD_BYTES,
} from "../src/lib/file-validation.js";
import { isValidProviderPayment } from "../src/modules/payments/provider-validation.js";

test("upload validation identifies supported file signatures", () => {
  const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const pdf = Buffer.from("%PDF-1.7");

  assert.deepEqual(identifyUpload(png, ["image/png"]), {
    contentType: "image/png",
    extension: "png",
  });

  assert.deepEqual(identifyUpload(pdf, ["application/pdf"]), {
    contentType: "application/pdf",
    extension: "pdf",
  });
});

test("payment confirmation requires provider status and exact transaction details", () => {
  const expected = { tranId: "CS123", amount: 1250, currency: "BDT" };
  const valid = {
    status: "VALID",
    tran_id: "CS123",
    amount: "1250.00",
    currency: "BDT",
  };

  assert.equal(isValidProviderPayment(valid, expected), true);
  assert.equal(
    isValidProviderPayment({ ...valid, tran_id: "other" }, expected),
    false,
  );
  assert.equal(
    isValidProviderPayment({ ...valid, amount: "12.50" }, expected),
    false,
  );
  assert.equal(
    isValidProviderPayment({ ...valid, status: "FAILED" }, expected),
    false,
  );
});

test("upload validation rejects spoofed, unsupported, and oversized files", () => {
  assert.throws(
    () => identifyUpload(Buffer.from("<svg></svg>"), ["image/png"]),
    (error: unknown) => error instanceof AppError && error.statusCode === 415,
  );
  assert.throws(
    () =>
      identifyUpload(
        Buffer.concat([Buffer.from("%PDF-"), Buffer.alloc(MAX_UPLOAD_BYTES)]),
        ["application/pdf"],
      ),
    (error: unknown) => error instanceof AppError && error.statusCode === 413,
  );
});
