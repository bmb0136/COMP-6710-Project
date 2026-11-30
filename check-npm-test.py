import sys
import os
import json
from typing import cast

try:
    with open(os.path.join(sys.argv[1], "package.json")) as f:
        package = cast(dict[str, object], json.load(f))
        test_script = cast(dict[str, str], package.get("scripts", {})).get("test", None)
        sys.exit(0 if test_script else 1)
except Exception as _:
    sys.exit(2)
