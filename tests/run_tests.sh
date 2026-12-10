#!/bin/sh
# Runs the parser tests with JavaScriptCore, which ships with macOS.
# Reads parser.js and tests/parser_tests.js. Writes nothing.
cd "$(dirname "$0")/.." || exit 1
/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc parser.js tests/parser_tests.js
