// Entry point of the standalone bundle loaded by native background hosts (standalone Hermes on
// Android). It only installs one global function; hosts pass JSON in and read JSON out.
import { PARSER_VERSION, parseJson } from './index.ts';

const host = globalThis as unknown as {
  __instashotParse?: (input: string) => string;
  __instashotParserVersion?: string;
};

host.__instashotParse = parseJson;
host.__instashotParserVersion = PARSER_VERSION;
