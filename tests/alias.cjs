// Lets the compiled test code resolve the app's "@/..." imports to tests/.build.
const Module = require("node:module");
const path = require("node:path");
const build = path.join(__dirname, ".build");
const original = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  if (request.startsWith("@/")) request = path.join(build, request.slice(2));
  return original.call(this, request, ...rest);
};
