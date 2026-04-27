#!/usr/bin/env python3
"""
Script para agregar onDelete: Cascade a relaciones de Prisma que no lo tienen.
"""

import re
import sys


def add_ondelete_to_file(filepath):
    with open(filepath, "r") as f:
        content = f.read()

    # Pattern to find @relation without onDelete
    # Matches: @relation("name") or @relation("name", fields: [...], references: [...])
    pattern = r"(@relation\([^)]+)(\))"

    def replace_relation(match):
        relation_text = match.group(1)
        closing_paren = match.group(2)

        # Skip if already has onDelete
        if "onDelete:" in relation_text:
            return match.group(0)

        # Add onDelete: Cascade
        return f"{relation_text}, onDelete: Cascade{closing_paren}"

    # Replace all relations without onDelete
    new_content = re.sub(pattern, replace_relation, content)

    # Count changes
    original_relations = len(re.findall(r"@relation\(", content))
    new_relations = len(re.findall(r"@relation\(", new_content))
    relations_with_ondelete = len(re.findall(r"onDelete:", new_content))

    print(f"Original relations: {original_relations}")
    print(f"Relations with onDelete after: {relations_with_ondelete}")

    # Write back
    with open(filepath, "w") as f:
        f.write(new_content)

    print(f"Updated {filepath}")


if __name__ == "__main__":
    filepath = "prisma/schema.prisma"
    add_ondelete_to_file(filepath)
