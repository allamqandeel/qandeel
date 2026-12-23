import { Module } from '@nestjs/common';
import { BackgroundIntelligenceModule } from '../background-intelligence/background-intelligence.module';
import { PersonalUnderstandingCaptureProviderModule } from './personal-understanding-capture-provider.module';
import { NO_SUPPLIED_MEMORIES, PersonalUnderstandingCaptureService, SUPPLIED_MEMORY_READER } from './personal-understanding-capture.service';

// S8A-03 CP2: the background Personal Understanding capture. It reads only through the background enrichment facade
// (the raw data API stays private to BackgroundIntelligenceModule) and writes nothing itself: the post-response
// dispatcher hands its verified command to the ONE atomic capture command (0291).
@Module({
  imports: [BackgroundIntelligenceModule, PersonalUnderstandingCaptureProviderModule],
  // SUPPLIED_MEMORY_READER: to be bound to the durable record of what the reply was given, once the reply writes one.
  providers: [PersonalUnderstandingCaptureService, { provide: SUPPLIED_MEMORY_READER, useValue: NO_SUPPLIED_MEMORIES }],
  exports: [PersonalUnderstandingCaptureService],
})
export class PersonalUnderstandingModule {}
