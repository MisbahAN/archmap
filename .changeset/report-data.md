---
"@misbahan/archmap": minor
---

Read `.csproj` and `Directory.Packages.props` dependencies. Package files archmap cannot read yet (Python, Rust, Ruby, Java, C++) are listed as "not read" instead of 0 dependencies. Schema labels now call relation fields "relation" and put FK on the plain `<name>Id` field. API routes without a handler name show the file. Entities no longer list a model twice.
