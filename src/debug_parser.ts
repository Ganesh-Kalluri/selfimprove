import { parseMathExpression } from "./content/parser/fallback-chain";
import { tokenize } from "./content/parser/tokenizer";

console.log("Tokens for '5 =':", tokenize("5 ="));
const res = parseMathExpression("5 =");
console.log("Result:", res);
