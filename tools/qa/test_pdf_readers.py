"""SM-61 · Verificação offline dos avisos dos leitores de fontes."""
from hashlib import sha256
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from unittest import TestCase, main

from pdf_readers import inspect_reader, verify


class Readers(TestCase):
    def setUp(self):
        self.folder = Path(__file__).parent
        self.data = json.loads((self.folder / "pdf-readers.json").read_text(encoding="utf-8"))
        self.files = self.data["fonttools"]["files"]
        self.external = next(path for path in self.files if path.endswith("LICENSE.external"))

    def test_installed_versions(self):
        pins = (self.folder / "requirements-pdf.txt").read_text(encoding="utf-8").splitlines()
        self.assertEqual(pins, [f"{name}=={entry['version']}" for name, entry in self.data.items()])
        verify(self.data)

    def test_collects_external_and_hashes_bytes(self):
        with TemporaryDirectory() as folder:
            path = Path(folder) / "LICENSE.external"
            path.write_bytes(b"Linha\r\n")
            package = SimpleNamespace(version="3", files=[path], locate_file=Path, metadata={
                "License": "anterior", "License-Expression": "MIT",
            })
            self.assertEqual(inspect_reader(package), {
                "version": "3", "license": "MIT",
                "files": {str(path): sha256(path.read_bytes()).hexdigest()},
            })

    def test_nested_license_without_standard_name(self):
        with TemporaryDirectory() as folder:
            path = Path(folder) / "demo.dist-info" / "licenses" / "other" / "OFL.txt"
            path.parent.mkdir(parents=True)
            path.write_bytes(b"Aviso")
            package = SimpleNamespace(version="1", files=[path], locate_file=Path, metadata={})
            self.assertIn(str(path), inspect_reader(package)["files"])

    def test_missing_external(self):
        del self.files[self.external]
        with self.assertRaisesRegex(ValueError, "fonttools"):
            verify(self.data)

    def test_changed_text(self):
        self.files[self.external] = "0" * 64
        with self.assertRaisesRegex(ValueError, "fonttools"):
            verify(self.data)

    def test_added_notice(self):
        self.files["NOTICE"] = "1" * 64
        with self.assertRaisesRegex(ValueError, "fonttools"):
            verify(self.data)

    def test_changed_version_or_license(self):
        for field in ("version", "license"):
            with self.subTest(field=field):
                data = {**self.data, "Brotli": {**self.data["Brotli"], field: "outra"}}
                with self.assertRaisesRegex(ValueError, "Brotli"):
                    verify(data)

    def test_missing_reader(self):
        del self.data["Brotli"]
        with self.assertRaisesRegex(ValueError, "Brotli"):
            verify(self.data)


if __name__ == "__main__":
    main()
