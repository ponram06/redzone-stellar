// Test-only stand-in for the extension messaging bridge. All signing keys are
// temporary, generated in the test runner, and can only sign testnet calls.
import { Address, Keypair, Networks, TransactionBuilder } from "@stellar/stellar-sdk";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import deployment from "../stellar/hybrid.json" with {type:"json"};

export async function mockExtension(page) {
  const wallet = Keypair.random();
  const publicKey = wallet.publicKey();
  const origin = "http://127.0.0.1:5231";
  const sign = text => Buffer.from(wallet.sign(createHash("sha256")
    .update("Stellar Signed Message:\n").update(text).digest())).toString("base64");
  const request = async (path,data,token="") => {
    const response = await fetch(origin+path,{method:"POST",
      headers:{"Content-Type":"application/json",origin,Authorization:"Bearer "+token},
      body:JSON.stringify(data)});
    assert.ok(response.ok);
    return response.json();
  };
  const {nonce,message} = await request("/challenge",{address:publicKey});
  const {token} = await request("/login",{nonce,signature:sign(message)});
  await request("/setup",{demo:true},token);
  await request("/logout",{},token);
  let wrongNetwork = true, decline = true;
  await page.exposeFunction("testWallet", msg => {
    const reply = { publicKey, signerAddress:publicKey, isConnected:true };
    if (msg.type === "REQUEST_NETWORK_DETAILS") {
      const networkPassphrase = wrongNetwork ? Networks.PUBLIC : Networks.TESTNET;
      wrongNetwork = false;
      return {...reply, networkDetails:{networkPassphrase,network:"TESTNET"}};
    }
    if (msg.type === "SUBMIT_BLOB") {
      assert.ok(msg.blob.startsWith("Sign in to RedZone on Stellar Testnet"));
      assert.equal(msg.accountToSign,publicKey);
      return {...reply,signedBlob:sign(msg.blob)};
    }
    if (msg.type !== "SUBMIT_TRANSACTION") return reply;
    assert.equal(msg.networkPassphrase, Networks.TESTNET);
    assert.equal(msg.accountToSign, publicKey);
    if (decline) {
      decline = false;
      return {apiError:{code:-4,message:"Declined"}};
    }
    const tx = TransactionBuilder.fromXDR(msg.transactionXdr, Networks.TESTNET);
    assert.equal(tx.source,publicKey);
    assert.equal(tx.operations.length,1);
    const call = tx.operations[0].func.invokeContract;
    assert.equal(Address.fromScAddress(call.contractAddress).toString(),deployment.contract);
    assert.ok(["fund","refund"].includes(call.functionName.toString()));
    tx.sign(wallet);
    return {...reply,signedTransaction:tx.toXdr()};
  });
  await page.addInitScript(() => {
    window.freighter = true;
    window.addEventListener("message", async ({source,data}) => {
      if (source !== window || data?.source !== "FREIGHTER_EXTERNAL_MSG_REQUEST") return;
      const reply = await window.testWallet(data);
      window.postMessage({...reply, source:"FREIGHTER_EXTERNAL_MSG_RESPONSE",messagedId:data.messageId},location.origin);
    });
  });
}
