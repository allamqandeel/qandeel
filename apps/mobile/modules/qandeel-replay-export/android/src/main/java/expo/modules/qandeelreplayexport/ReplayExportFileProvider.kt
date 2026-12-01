package expo.modules.qandeelreplayexport

import androidx.core.content.FileProvider

/** S8B-07 CP2-B — the module's own FileProvider (its own authority), so no other provider's paths are widened. */
class ReplayExportFileProvider : FileProvider()
