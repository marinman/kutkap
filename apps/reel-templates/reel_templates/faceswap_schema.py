"""Prints FaceFusion's headless-run options (flag, choices, default) as JSON.

Run with FaceFusion's own Python and FaceFusion on the path; it reads the
options straight from FaceFusion's argument parser, so they always match the
installed version.
"""

import argparse
import json
import sys

sys.argv = ["facefusion.py"]
from facefusion import program  # noqa: E402

parser = program.create_program()
subparsers = next(a for a in parser._actions if isinstance(a, argparse._SubParsersAction))
options = []
for action in subparsers.choices["headless-run"]._actions:
    if not action.option_strings or action.dest == "help":
        continue
    choices = action.choices
    options.append({
        "flag": action.option_strings[-1],
        "choices": list(choices) if choices is not None and not isinstance(choices, range) else None,
        "default": action.default,
        "multiple": action.nargs == "+",
        "type": getattr(action.type, "__name__", None),
    })
json.dump(options, sys.stdout, default=str)
