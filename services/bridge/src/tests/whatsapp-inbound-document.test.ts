import { describe, expect, it } from "vitest";
import { extractInboundDocument } from "../providers/whatsapp-cloud.js";

describe("extractInboundDocument", () => {
  it("reads the sender, message id, and document media id", () => {
    const extracted = extractInboundDocument({
      entry: [
        {
          changes: [
            {
              value: {
                messages: [
                  {
                    from: "919800000001",
                    id: "wamid.1",
                    type: "document",
                    document: { id: "media-1", filename: "sites.csv", mime_type: "text/csv" },
                  },
                ],
              },
            },
          ],
        },
      ],
    });
    expect(extracted).toEqual({
      fromE164: "919800000001",
      providerMessageId: "wamid.1",
      mediaId: "media-1",
      filename: "sites.csv",
      mimeType: "text/csv",
    });
  });

  it("returns null when the message is not a document", () => {
    expect(
      extractInboundDocument({
        entry: [{ changes: [{ value: { messages: [{ from: "9198", id: "wamid.2", type: "text" }] } }] }],
      })
    ).toBeNull();
  });
});
