package com.example.data.local

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Update
import kotlinx.coroutines.flow.Flow

@Dao
interface GoldenOddsDao {
    // Profiles
    @Query("SELECT * FROM profiles WHERE id = :id LIMIT 1")
    fun observeProfile(id: String): Flow<ProfileEntity?>

    @Query("SELECT * FROM profiles WHERE id = :id LIMIT 1")
    suspend fun getProfileById(id: String): ProfileEntity?

    @Query("SELECT * FROM profiles WHERE LOWER(email) = LOWER(:email) LIMIT 1")
    suspend fun getProfileByEmail(email: String): ProfileEntity?

    @Query("SELECT * FROM profiles WHERE phone = :phone LIMIT 1")
    suspend fun getProfileByPhone(phone: String): ProfileEntity?

    @Query("SELECT COUNT(*) FROM profiles WHERE role IN ('admin', 'founder')")
    suspend fun countAdmins(): Int

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertProfile(profile: ProfileEntity)

    @Query("UPDATE profiles SET defaultBookmaker = :bookmaker WHERE id = :id")
    suspend fun updateProfileDefaultBookie(id: String, bookmaker: String)

    @Query("DELETE FROM profiles WHERE id = :id")
    suspend fun deleteProfile(id: String)

    // Tipsters
    @Query("SELECT * FROM tipsters ORDER BY roi DESC")
    fun observeTipsters(): Flow<List<TipsterEntity>>

    @Query("SELECT * FROM tipsters WHERE isFounder = 1 ORDER BY roi DESC")
    fun observeFoundingTipsters(): Flow<List<TipsterEntity>>

    @Query("SELECT * FROM tipsters ORDER BY weeklyProfit DESC")
    fun observeHotTipsters(): Flow<List<TipsterEntity>>

    @Query("SELECT * FROM tipsters WHERE id = :id LIMIT 1")
    suspend fun getTipsterById(id: String): TipsterEntity?

    @Query("UPDATE tipsters SET followersCount = followersCount + :delta WHERE id = :id")
    suspend fun adjustTipsterFollowers(id: String, delta: Int)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertTipster(tipster: TipsterEntity)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertTipsters(tipsters: List<TipsterEntity>)

    @Query("DELETE FROM tipsters WHERE id IN ('tipster_magazi', 'tipster_nelly', 'tipster_ai', 'tipster_juma', 'tipster_zuberi', 'tipster_baraka')")
    suspend fun deleteDemoTipsters()

    @Query("DELETE FROM profiles WHERE id IN ('tipster_ai', 'demo', 'test', 'john', 'jane', 'admin')")
    suspend fun deleteDemoProfiles()

    @Query("DELETE FROM slips WHERE tipsterId IN ('tipster_magazi', 'tipster_nelly', 'tipster_ai', 'tipster_juma', 'tipster_zuberi', 'tipster_baraka')")
    suspend fun deleteDemoSlips()

    // Slips
    @Query("SELECT * FROM slips ORDER BY createdAt DESC")
    fun observeAllSlips(): Flow<List<SlipEntity>>

    @Query("SELECT * FROM slips WHERE isSlipOfDay = 0 AND approved = 1 ORDER BY createdAt DESC")
    fun observeUpcomingSlips(): Flow<List<SlipEntity>>

    @Query("SELECT * FROM slips WHERE isSlipOfDay = 1 ORDER BY createdAt DESC LIMIT 1")
    fun observeSlipOfDay(): Flow<SlipEntity?>

    @Query("SELECT * FROM slips WHERE id = :id LIMIT 1")
    suspend fun getSlipById(id: Long): SlipEntity?

    @Query("SELECT * FROM slips WHERE tipsterId = :tipsterId")
    suspend fun getSlipsByTipster(tipsterId: String): List<SlipEntity>

    @Query("SELECT COUNT(*) FROM slips")
    suspend fun countSlips(): Int

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertSlip(slip: SlipEntity): Long

    @Update
    suspend fun updateSlip(slip: SlipEntity)

    @Query("UPDATE slips SET isSlipOfDay = 0 WHERE isSlipOfDay = 1")
    suspend fun clearSlipOfDayFlags()

    @Query("UPDATE slips SET isSlipOfDay = 1, approved = 1 WHERE id = :slipId")
    suspend fun markAsSlipOfDay(slipId: Long)

    @Query("UPDATE slips SET approved = :approved WHERE id = :slipId")
    suspend fun setSlipApproved(slipId: Long, approved: Boolean)

    @Query("UPDATE slips SET status = :status WHERE id = :slipId")
    suspend fun updateSlipStatus(slipId: Long, status: String)

    @Query("DELETE FROM slips WHERE id = :slipId")
    suspend fun deleteSlip(slipId: Long)

    // Legs
    @Query("SELECT * FROM slip_legs ORDER BY id ASC")
    fun observeAllLegs(): Flow<List<SlipLegEntity>>

    @Query("SELECT * FROM slip_legs WHERE slipId = :slipId ORDER BY id ASC")
    suspend fun getLegsForSlip(slipId: Long): List<SlipLegEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertLegs(legs: List<SlipLegEntity>)

    // Booking Codes
    @Query("SELECT * FROM booking_codes ORDER BY id ASC")
    fun observeAllBookingCodes(): Flow<List<BookingCodeEntity>>

    @Query("SELECT * FROM booking_codes WHERE slipId = :slipId")
    suspend fun getBookingCodesForSlip(slipId: Long): List<BookingCodeEntity>

    @Query("DELETE FROM booking_codes WHERE slipId = :slipId AND LOWER(bookmaker) = LOWER(:bookmaker)")
    suspend fun deleteBookingCode(slipId: Long, bookmaker: String)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertBookingCodes(codes: List<BookingCodeEntity>)

    // Comments
    @Query("SELECT * FROM comments ORDER BY createdAt DESC")
    fun observeAllComments(): Flow<List<CommentEntity>>

    @Query("SELECT * FROM comments WHERE slipId = :slipId ORDER BY createdAt DESC")
    fun observeCommentsForSlip(slipId: Long): Flow<List<CommentEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertComment(comment: CommentEntity)

    @Query("DELETE FROM comments WHERE userId = :userId")
    suspend fun deleteCommentsByUser(userId: String)

    // Likes
    @Query("SELECT * FROM likes")
    fun observeAllLikes(): Flow<List<LikeEntity>>

    @Query("SELECT COUNT(*) FROM likes WHERE slipId = :slipId AND userId = :userId")
    suspend fun hasUserLiked(slipId: Long, userId: String): Int

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertLike(like: LikeEntity)

    @Query("DELETE FROM likes WHERE slipId = :slipId AND userId = :userId")
    suspend fun deleteLike(slipId: Long, userId: String)

    @Query("DELETE FROM likes WHERE userId = :userId")
    suspend fun deleteLikesByUser(userId: String)

    // Follows
    @Query("SELECT tipsterId FROM follows WHERE userId = :userId")
    fun observeFollowedTipsterIds(userId: String): Flow<List<String>>

    @Query("SELECT COUNT(*) FROM follows WHERE tipsterId = :tipsterId AND userId = :userId")
    suspend fun isFollowing(tipsterId: String, userId: String): Int

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertFollow(follow: FollowEntity)

    @Query("DELETE FROM follows WHERE tipsterId = :tipsterId AND userId = :userId")
    suspend fun deleteFollow(tipsterId: String, userId: String)

    @Query("DELETE FROM follows WHERE userId = :userId")
    suspend fun deleteFollowsByUser(userId: String)

    // Notifications
    @Query("SELECT * FROM notifications ORDER BY createdAt DESC")
    fun observeNotifications(): Flow<List<NotificationEntity>>

    @Query("SELECT COUNT(*) FROM notifications WHERE isRead = 0")
    fun observeUnreadNotificationCount(): Flow<Int>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertNotification(notification: NotificationEntity)

    @Query("UPDATE notifications SET isRead = 1")
    suspend fun markAllNotificationsRead()

    // Cached Fixtures
    @Query("SELECT * FROM cached_fixtures ORDER BY CASE WHEN status = 'LIVE' THEN 0 WHEN status = 'HT' THEN 1 ELSE 2 END, updatedAt DESC")
    fun observeFixtures(): Flow<List<CachedFixtureEntity>>

    @Query("SELECT * FROM cached_fixtures")
    suspend fun getAllFixturesOnce(): List<CachedFixtureEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertFixtures(fixtures: List<CachedFixtureEntity>)

    // My Saved Accas
    @Query("SELECT * FROM my_accas WHERE userId = :userId ORDER BY createdAt DESC")
    fun observeMyAccas(userId: String): Flow<List<MyAccaEntity>>

    @Query("SELECT * FROM my_acca_legs ORDER BY id ASC")
    fun observeAllMyAccaLegs(): Flow<List<MyAccaLegEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertMyAcca(acca: MyAccaEntity): Long

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertMyAccaLegs(legs: List<MyAccaLegEntity>)

    @Query("DELETE FROM my_accas WHERE id = :accaId")
    suspend fun deleteMyAcca(accaId: Long)

    @Query("DELETE FROM my_accas WHERE userId = :userId")
    suspend fun deleteMyAccasByUser(userId: String)

    // NAP Picks
    @Query("SELECT * FROM nap_picks ORDER BY updatedAt DESC")
    fun observeNapPicks(): Flow<List<NapPickEntity>>

    @Query("SELECT COUNT(*) FROM nap_picks")
    suspend fun countNapPicks(): Int

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertNapPick(nap: NapPickEntity)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertNapPicks(naps: List<NapPickEntity>)

    // Odds Comparison
    @Query("SELECT * FROM odds_comparison")
    fun observeAllOddsComparisons(): Flow<List<OddsComparisonEntity>>

    @Query("SELECT * FROM odds_comparison WHERE fixtureId = :fixtureId ORDER BY bookmaker ASC")
    fun observeOddsForFixture(fixtureId: String): Flow<List<OddsComparisonEntity>>

    @Query("SELECT COUNT(*) FROM odds_comparison")
    suspend fun countOddsComparisons(): Int

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertOddsComparisons(list: List<OddsComparisonEntity>)
}
