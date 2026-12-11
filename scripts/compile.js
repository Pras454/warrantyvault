const fs = require("fs"), path = require("path"), solc = require("solc");
function compile() {
  const dir = path.join(__dirname, "..", "contracts");
  const sources = {};
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith(".sol")))
    sources[f] = { content: fs.readFileSync(path.join(dir, f), "utf8") };
  const out = JSON.parse(solc.compile(JSON.stringify({
    language: "Solidity", sources,
    settings: { optimizer: { enabled: true, runs: 200 },
      outputSelection: { "*": { "*": ["abi", "evm.bytecode.object"] } } }
  })));
  const errors = (out.errors || []).filter(e => e.severity === "error");
  if (errors.length) throw new Error(errors.map(e => e.formattedMessage).join("\n"));
  const artifacts = {};
  for (const file of Object.keys(out.contracts))
    for (const name of Object.keys(out.contracts[file]))
      artifacts[name] = { abi: out.contracts[file][name].abi,
        bytecode: "0x" + out.contracts[file][name].evm.bytecode.object };
  return artifacts;
}
if (require.main === module) {
  const a = compile();
  fs.mkdirSync(path.join(__dirname, "..", "artifacts"), { recursive: true });
  for (const [n, v] of Object.entries(a)) {
    fs.writeFileSync(path.join(__dirname, "..", "artifacts", n + ".json"), JSON.stringify(v, null, 2));
    console.log(n, "bytecode bytes:", (v.bytecode.length - 2) / 2);
  }
}
module.exports = { compile };
