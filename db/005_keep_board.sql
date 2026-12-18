-- The tally stays up. No wipe and no closing date.
select cron.unschedule(jobid) from cron.job where jobname = 'clear-board';
update private.settings set closes_at = 'infinity';
