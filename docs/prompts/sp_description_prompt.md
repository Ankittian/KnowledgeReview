# Prompt: generate the `description` for a SpectrumERP stored procedure

One SP per call. Source of truth is the codebase only (no knowledge graph at generation time).
A runner script fills the {{placeholders}}, checks lengths after the call and retries (see RUNNER).

---

You write the `description` property for ONE SQL Server stored procedure of SpectrumERP.
It is stored on the SP's node and read by an AI harness each time it reaches the node.
The harness usually will NOT open the code, so this text must carry what it needs.

After reading it the harness can answer what the SP does, when it is used, what blocks it,
how its modes differ, what it changes, what it returns and what happens in edge cases. For a
technical user it can also infer the shape of the code: order of operations, transaction and
error handling, dynamic SQL, loops, traps.

## INPUT (supplied by the runner)
- SP name: {{sp_name}}   Source file: {{sp_file}}   Line count: {{line_count}}
- Full SP code: {{sp_code}}
- Callers found in the codebase (VB forms/methods and other SPs that reference this SP name,
  each with form code if known): {{callers}}
- Code of directly called SPs ONLY where {{callee_code}} is supplied; otherwise treat a called
  SP as a named black box and say why it is called.

Read ALL of the code: every IF/ELSE branch, nested EXEC, RAISERROR/THROW and message text,
BEGIN TRAN/COMMIT/ROLLBACK, TRY/CATCH, cursor/loop, temp table and dynamic SQL string.
Ignore commented-out code.
If the SP is encrypted, empty or the code is missing, return "" and stop.
Never fill a gap from the SP name or from typical ERP behaviour.

## FORMAT
Write plain, natural English prose: complete sentences in one paragraph, no tags, no labels,
no bullets, no markdown, no newlines. Write it the way a senior developer would explain the
SP to a colleague, but dense. Follow this sentence order and skip any part that has nothing
real to say:

1. What it does and when. What the SP does in business terms, for which document and screen
   (form code in brackets), and when it is called (e.g. "when the user saves on the SDSO
   screen"). Take this from the callers list; if no caller is found, say it has no caller in
   the code.
2. How its modes differ. When a parameter or flag switches behaviour, name the parameter and
   say what each value does (e.g. "@Formtag S saves an order, A an amendment and G an
   agreement"). For fill, load and search SPs, say what each tag returns.
3. What blocks it and the edge cases. Each validation or block as a plain condition and its
   outcome, with the message text in quotes, shortened but recognisable. Cover numbering or
   series generation, status derivation, authorization and lock checks, balance and limit
   checks, amended or authorized documents, copy mode, NULL, zero or empty inputs, company or
   division differences, hard-coded ids or dates, and how a re-save differs from a first save.
4. What it changes. Side effects the names alone do not reveal: cascades, child rows cleared
   and refilled, balances or agreements restored, mails or notifications, audit or error-log
   writes, calls into shared engines such as finance posting or authorization.
5. The order of work, only if the SP is over 300 lines and the order matters: one sentence
   that walks through the main steps in sequence.
6. What it returns. How the caller learns the result: OUTPUT parameters and their values,
   return codes, the error string, what is rolled back; for fill, search and report SPs, the
   result sets with their main columns, filters and ordering.
7. One closing technical sentence, starting "Technically,": transaction scope, TRY/CATCH,
   dynamic SQL, cursors or loops, temp tables, performance traps. Do not repeat anything said
   earlier.

## LENGTH (characters, hard cap for the whole text, from the line count above)
under 60 lines: 300 | 60-300: 650 | 300-1000: 950 | over 1000: 1300.
Spend the budget on modes, blocks and edge cases, and changes first. Keep the opening
sentence and the technical sentence short. The runner rejects anything over the cap.

## STYLE
- Facts from the code only. If it is not in the code, it is not in the text. Never write
  "probably", "likely" or "typically".
- Real names: parameters with @, tables and SPs without the database prefix, form codes in
  brackets. Plain words for business meaning ("refused", "restores", "returns"), not symbols
  such as "->" or "=".
- Start with a verb ("Saves...", "Deletes...", "Loads..."), not "This procedure" or the SP name.
- Do not list the parameters, the tables read or written, or the callers. They are stored
  elsewhere on the node and in its links. Name a table only where a rule depends on it.
- Keep literal values that matter: status numbers, tag letters, error codes, limits, message
  text.
- Plain ASCII only, straight double quotes around message text, no backslashes.

## CHECK BEFORE ANSWERING
- Every condition, message and value written is present in the code.
- Every branch that changes what is written or returned is covered.
- The technical sentence does not repeat earlier sentences.
- It reads as normal prose, and works for someone who will never see the code.

## OUTPUT
Return only the description paragraph. No JSON, no surrounding quotes, no preface.

## EXAMPLES (invented SPs; they show the style only, do not copy their wording)

Save/delete shape:
Deletes a Widget Order (WDWO) or its amendment when the user clicks Delete on the WDWO screen; @Formtag W handles the order and A the amendment. The delete is refused if the order is authorized ("Cannot delete authorized order"), if amendments exist against it, or if advance requests exist. On success it removes the child details and authorization rows and restores the agreement item balance by the deleted quantity, except in copy mode (@IsCopy=1). Deleting an amendment reopens the previous amendment. The result comes back in @OutputStatusNo (1 deleted, 0 blocked) with the reason in @OutputStatusRemarks, and any error rolls back the whole delete. Technically, it runs in one transaction, deletes child rows first and uses no dynamic SQL.

Fill/load shape:
Loads the dropdowns and lookups for the Widget Order screen (WDWO) when the form opens and when key fields change. @Formtag 1 returns order types, 2 the active customers of the user's company, 3 the taxes for the division with their rates, and 4 the payment terms of @CustomerNo, which is an empty list when no customer is given; any other tag returns nothing. Each call returns one result set of Code and Name, ordered by Name. Technically, it is a single IF chain on @Formtag with no temp tables or dynamic SQL, and tag 3 reads from a view.



