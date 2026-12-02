import { describe, expect, it } from "vitest";
import { poolOptionsFor } from "./db";

const TLS = { minVersion: "TLSv1.2", rejectUnauthorized: true, verifyIdentity: true };

describe("poolOptionsFor", () => {
  it("leaves a plain MySQL URL alone", () => {
    const url = "mysql://voyage:secret@127.0.0.1:3306/voyage";
    expect(poolOptionsFor(url, false)).toEqual({ uri: url });
  });

  it("turns TLS on for TiDB Cloud hosts", () => {
    const url = "mysql://abc123.root:secret@gateway01.eu-central-1.prod.aws.tidbcloud.com:4000/test";
    expect(poolOptionsFor(url, false)).toEqual({ uri: url, ssl: TLS });
  });

  it("turns TLS on for any host when asked to", () => {
    const url = "mysql://voyage:secret@db.example.com:3306/voyage";
    expect(poolOptionsFor(url, true)).toEqual({ uri: url, ssl: TLS });
  });

  it("keeps an ssl setting the URL already has", () => {
    const url =
      'mysql://abc123.root:secret@gateway01.eu-central-1.prod.aws.tidbcloud.com:4000/test?ssl={"rejectUnauthorized":true}';
    expect(poolOptionsFor(url, true)).toEqual({ uri: url });
  });
});
