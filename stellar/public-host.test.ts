import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { request } from "node:http";
import { Keypair } from "@stellar/stellar-sdk";
import { messageHash } from "./sessions.js";

test("public host restricts origin, rejects replay and disables the local faucet", {timeout:20000}, async t => {
  const origin = "https://arena.example";
  const child = spawn(process.execPath,["--import","tsx","arena-server.ts"], {
    env:{...process.env,ARENA_PORT:"0",ARENA_ORIGIN:origin},windowsHide:true
  });
  t.after(() => child.kill());
  const [ready] = await once(child.stdout!,"data");
  const port = Number(String(ready).trim().split(" ").pop());
  assert.ok(port > 0);
  function send(path:string, data?:object, token="", source=origin, host="arena.example") {
    return new Promise<{status:number;body:string}>((resolve,reject) => {
      const req = request({host:"127.0.0.1",port,path,method:data?"POST":"GET",headers:{
        Host:host,Origin:source,Authorization:"Bearer "+token,"Content-Type":"application/json"
      }}, res => {
        let body = "";
        res.on("data", chunk => {body += chunk;});
        res.on("end",()=>resolve({body,status:res.statusCode!}));
      });
      req.on("error",reject);
      req.end(JSON.stringify(data));
    });
  }
  const key = Keypair.random();
  const address = key.publicKey();
  assert.equal(JSON.parse((await send("/lobby")).body).local,false);
  assert.equal((await send("/lobby",undefined,"",origin,"other.example")).status,403);
  assert.equal((await send("/challenge",{address},"","https://other.example")).status,403);
  assert.equal((await send("/play",{})).status,401);
  const {nonce,message} = JSON.parse((await send("/challenge",{address})).body);
  assert.ok(message.includes(origin));
  const proof = {nonce,signature:Buffer.from(key.sign(messageHash(message))).toString("base64")};
  const {token} = JSON.parse((await send("/login",proof)).body);
  assert.ok(token);
  assert.equal((await send("/login",proof)).status,401);
  assert.equal((await send("/setup",{demo:true},token)).status,403);
  assert.equal((await send("/logout",{},token)).status,200);
  assert.equal((await send("/publish",{id:1},token)).status,401);
});
