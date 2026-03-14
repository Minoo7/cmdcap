#!/usr/bin/env python3
import json
from pathlib import Path


def load_config():
    config_path = Path(__file__).with_name("demo-config.json")
    with config_path.open() as fh:
        return json.load(f)


print(load_config()["name"])
