# Organizer task packs

Open /app/organizer and download the practice pack. Edit the single JSON object and choose **Test a different checklist**. Imports are for local testing and report export only. Use fictional data for the practice task.

To enable shared submissions, review the instructions and rules, append the object to the array in organizer.json and run npm test and npm run typecheck. Keep previous versions intact for existing reports. Increment version whenever requirements change. The server evaluates submissions using the registered definition. Never encode professional decisions as rules.

## Pack format

Use the example in organizer.json and the strict schema in ../lib/organizer.ts. Give steps, fields, calculations and rules distinct IDs using lowercase letters, digits and underscores, starting with a letter. Keep the calculations and rules arrays even when empty.

- Order steps as the worker should perform them. Each needs an instruction and at least one required field.
- Fields accept text, choice with a choices array, or number with optional min, max, integer and unit. Each field needs a required boolean. Add evidence entries such as `{"type":"document","min":1}` for a slip image. Photo and audio slots use "photo" and "audio". Each type allows one to five attachments per requirement.
- Calculations use add, subtract, multiply or divide with left and right operands. Reference required numeric fields or earlier calculations by ID. One operand may be a numeric constant. Set precision to 0 through 6 decimal places. Use consistent units. There is no automatic unit conversion.
- Rules describe expected conditions. Use eq or ne for text comparisons with another field or a literal such as `{"literal":"Intact"}`. Numbers also support lt, lte, gt and gte. A failed block rule prevents submission. A failed review rule raises the message for an expert while preserving the worker's observation.

## Acceptance check

Enter a delivery reference, attach a legible sample slip listing 12 items and record 10 received. Expect a difference of -2 and a review flag. Edit the count to 12 and verify that the difference becomes 0 and the flag clears. The worker transcribes the slip. An image quality check does not verify the printed quantity.
