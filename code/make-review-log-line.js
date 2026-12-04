// n8n Code node: "Make review log line"
// One line for the Log tab: who uploaded the document and who checked it.
return [{ json: $('Apply reviewer fixes').first().json._log }];
